var e=`# Mission "The key is in the tables": break one table of wbaes64.exe and see what changes in the output.
#   python wbaes64_poke.py wbaes64.exe ROUND POSITION ROW        ROUND 0..8, POSITION 0..15, ROW 0..3
# Xors one byte into every entry of T[ROUND][POSITION], in a copy of the program, and runs the copy.
import os, subprocess, sys, tempfile

T_OFFSET = 0xD400                    # file offset of T. One table T[round][position] is 256 entries of 4 bytes.
BLOCK = '00' * 16


def run(exe, block=BLOCK):
    return bytes.fromhex(subprocess.run([exe, block], capture_output=True, timeout=30).stdout.decode().strip())


def poke(path, rnd, pos, row, flip=0x5A):
    data = bytearray(open(path, 'rb').read())
    base = T_OFFSET + (rnd * 16 + pos) * 1024
    for x in range(256):
        data[base + 4 * x + row] ^= flip
    tmp = os.path.join(tempfile.mkdtemp(), 'poked.exe')
    open(tmp, 'wb').write(data)
    try:
        return run(tmp)
    finally:
        os.remove(tmp)
        os.rmdir(os.path.dirname(tmp))


if __name__ == '__main__':
    exe, rnd, pos, row = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4])
    good, bad = run(os.path.abspath(exe)), poke(exe, rnd, pos, row)
    print('good', good.hex().upper())
    print('bad ', bad.hex().upper())
    changed = [i for i in range(16) if good[i] != bad[i]]
    print('%d bytes changed, at positions %s' % (len(changed), changed))
`,t=`# Mission "The key is in the tables": gets the AES key out of wbaes64.exe with faults.
#   python wbaes64_dfa.py wbaes64.exe
# Step 1 breaks the tables of round 8 in a copy of the program, one state byte at a time, and collects wrong outputs.
# Step 2 solves the last round key from the differences. Step 3 runs the key schedule backwards.
import itertools, os, random, shutil, subprocess, sys, tempfile

T_OFFSET = 0xD400                    # file offset of the round tables: T[round][position][value] = 4 bytes
BLOCK = '00' * 16                    # the block we encrypt again and again
MIX = [[2, 3, 1, 1], [1, 2, 3, 1], [1, 1, 2, 3], [3, 1, 1, 2]]


def xtime(a):
    a <<= 1
    return (a ^ 0x11B) & 0xFF if a & 0x100 else a


def gmul(a, b):
    r = 0
    while b:
        if b & 1:
            r ^= a
        a, b = xtime(a), b >> 1
    return r


def make_sbox():
    inv = [0] + [next(b for b in range(1, 256) if gmul(a, b) == 1) for a in range(1, 256)]
    box = []
    for a in range(256):
        x = y = inv[a]
        for s in range(1, 5):
            y ^= ((x << s) | (x >> (8 - s))) & 0xFF
        box.append(y ^ 0x63)
    return box


SBOX = make_sbox()
INV = [SBOX.index(i) for i in range(256)]


def run(exe, block=BLOCK):
    return bytes.fromhex(subprocess.run([exe, block], capture_output=True, timeout=30).stdout.decode().strip())


def faulty_outputs(path, per_byte=2, seed=7):
    """breaks one output byte of one round-8 table at a time. Returns the good output and a list of (row, bad output)."""
    data = open(path, 'rb').read()
    tmp = tempfile.mkdtemp()
    good = run(os.path.abspath(path))
    rnd, out = random.Random(seed), []
    try:
        for p, row, n in itertools.product(range(16), range(4), range(per_byte)):
            bad = bytearray(data)
            flip = rnd.randrange(1, 256)
            base = T_OFFSET + (7 * 16 + p) * 1024           # round index 7: what it writes is the input of the last full round
            for x in range(256):
                bad[base + 4 * x + row] ^= flip
            exe = os.path.join(tmp, 'f%d_%d_%d.exe' % (p, row, n))
            open(exe, 'wb').write(bad)
            out.append((row, run(exe)))
            os.remove(exe)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    return good, out


def candidates(good, bad, row):
    """One fault in a byte of row \`row\` before the last MixColumns changes four output bytes.
    Returns (positions, set of possible 4-byte pieces of the last round key at those positions), or None if the pattern is wrong."""
    diff = [i for i in range(16) if good[i] != bad[i]]
    if len(diff) != 4:
        return None
    col = (diff[0] // 4 + diff[0] % 4) % 4                  # undo the last ShiftRows: all four came from one column
    pos = [r + 4 * ((col - r) % 4) for r in range(4)]       # pos[r]: where row r of that column ends up in the output
    if sorted(pos) != diff:
        return None
    found = set()
    # TODO. For every possible d (1..255) and every row r of the column:
    #   want = gmul(MIX[r][row], d)
    #   keep the key bytes k with  INV[good[q] ^ k] ^ INV[bad[q] ^ k] == want   (q = pos[r])
    # A d for which all four rows have at least one k gives candidates: every combination of the four lists.
    # Add them to found as tuples (k for row 0, k for row 1, k for row 2, k for row 3).
    raise NotImplementedError
    return tuple(pos), found


def last_round_key(good, faults):
    sets = {}
    for row, bad in faults:
        c = candidates(good, bad, row)
        if c:
            sets[c[0]] = sets[c[0]] & c[1] if c[0] in sets else c[1]
    key = [None] * 16
    for pos, s in sets.items():
        assert len(s) == 1, 'need more faults for positions %s: %d candidates left' % (pos, len(s))
        for q, k in zip(pos, next(iter(s))):
            key[q] = k
    assert None not in key, 'a column got no usable fault'
    return bytes(key)


def master_key(k10):
    """the AES-128 key schedule, backwards"""
    w = [None] * 40 + [list(k10[i:i + 4]) for i in range(0, 16, 4)]
    rcon = [1]
    for _ in range(9):
        rcon.append(xtime(rcon[-1]))
    for i in range(43, 3, -1):
        t = list(w[i - 1])
        if i % 4 == 0:
            t = [SBOX[t[1]] ^ rcon[i // 4 - 1], SBOX[t[2]], SBOX[t[3]], SBOX[t[0]]]
        w[i - 4] = [a ^ b for a, b in zip(w[i], t)]
    return bytes(sum(w[0:4], []))


if __name__ == '__main__':
    good, faults = faulty_outputs(sys.argv[1])
    usable = sum(1 for row, bad in faults if candidates(good, bad, row))
    print('%d faulty runs, %d with the four-byte pattern' % (len(faults), usable))
    k10 = last_round_key(good, faults)
    print('last round key', k10.hex().upper())
    print('AES key       ', master_key(k10).hex().upper())
`,n=e=>"```\n"+e.replace(/^\n/,``).replace(/\n*$/,`
`)+"```",r={id:`m02`,title:`The key is in the tables`,target:`BlinkVault cipher (Blinksoft)`,binary:`wbaes64.exe`,minutes:100,xp:900,skills:[`white-box crypto`,`AES internals`,`fault injection (DFA)`],brief:`AES with the key dissolved into 200 KB of lookup tables. No key in memory, ever. Break the tables on purpose and the wrong answers give the key away.`,status:`playable`,steps:[{kind:`chat`,title:`No key anywhere`,lines:[{who:`kestrel`,text:`**BlinkVault** encrypts every note with AES. one key for all customers, inside the program. get the key and we read every vault file ever made.`},{who:`patchwork`,text:`easy, right? break on the AES, dump the key from memory. except there is no key in memory. not at start, not during, not after. i searched every byte.`},{who:`patchwork`,text:"no S-box either. `63 7C 77 7B`: zero hits. it encrypts correctly and it does not contain AES."},{who:`mov_eax`,text:`it does. it is a **white box**. they took AES with the key already in it and baked the whole thing into lookup tables. the key is in there the way an egg is in a cake.`},{who:`kestrel`,text:`so un-bake it.`},{who:`mov_eax`,text:`nobody reads those tables. you **break** them. flip one byte in the right table, look at how the output goes wrong. AES is so regular that its mistakes spell the key.`}]},{kind:`read`,title:`What a white box is`,tldr:`A cipher built for a machine the attacker owns. The key is merged into tables, and every value between two tables is scrambled.`,body:`
Normal crypto assumes a **black box**: the attacker sees input and output, never the inside. On your own PC that is a joke. You have a debugger. Any key that is ever in memory is yours, which is exactly what patchwork tried.

A **white box** is a cipher written for the attacker's machine. The idea, published by Chow, Eisen, Johnson and van Oorschot in 2002:

**1. Merge the key into the tables.** AES does \`S[x ^ k]\` per byte: xor a key byte, look up the S-box. For a fixed key byte that is just another table:

${n(`
T[x] = S[x ^ k]          one table per key byte, k is gone
`)}

256 entries, and \`k\` is not stored anywhere. Still weak: \`T[0]\` is \`S[k]\`, and the S-box is public, so one lookup gives \`k\` back.

**2. Scramble what flows between tables.** Pick a secret shuffle \`F\` of the 256 byte values. Every table writes \`F(value)\` instead of the value, and the next table starts by undoing \`F\`:

${n(`
T1[x] = F( S[x ^ k1] )
T2[y] = S[ F⁻¹(y) ^ k2 ]
`)}

\`F\` is never in the program either. It is folded into the tables on both sides. Now \`T1[0]\` is \`F(S[k1])\`, and without \`F\` that tells you nothing.

**3. Do the same for everything else.** AES also mixes bytes (MixColumns) with xor. Two scrambled bytes cannot be xored directly, so xor becomes a table too: \`XT[a][b] = F(F⁻¹(a) ^ F⁻¹(b))\`.

What you get is a program that does nothing but look things up. No xor with a key, no S-box, no arithmetic. Every byte you see in the debugger between first and last table is scrambled.

Who ships this: DRM for video and music, payment apps on phones, licence systems. Anything that must decrypt on a machine its maker does not trust.
`},{kind:`checklist`,title:`Set up`,intro:`One file, and Python. No debugger needed for this job, though you are free to look.`,items:["I downloaded `wbaes64.exe` into `C:\\ra`","In a console I ran `wbaes64.exe 00000000000000000000000000000000` and got `A2C01D174283DB8E0AD14DC689219BB2`. Same block in, same block out, every time","I searched the file for the start of the AES S-box, `63 7C 77 7B F2 6B 6F C5`, in a hex editor (or `data.find(...)` in Python). Nothing",`I know the block size: 16 bytes in, 16 bytes out. This is AES-128, one block at a time`]},{kind:`read`,title:`Read the cipher`,tldr:`One function, three tables: round tables T, an xor table XT, a last-round table TL. Together 212 KB.`,body:`
The whole cipher is the function at \`140001000\`. It loads two addresses at the top:

${n(`
140001015  lea r11, [14000E000]        ; T
14000101E  lea r8,  [140032000]        ; XT
   ...
140001033  shl r10, 0E                 ; round * 4000h
140001050  movzx eax, byte ptr [rcx+rsi]       ; a state byte
140001054  mov   ebx, dword ptr [r11+rax*4]    ; its entry in T: four bytes
   ...
140001081  movzx r14d, byte ptr [r14+r9]       ; XT[a][b]
`)}

Three tables, back to back in the data section:

${n(`
table  address     file offset  size     shape
T      14000E000   D400         24000    [9 rounds][16 positions][256 values][4 bytes]
XT     140032000   31400        10000    [256][256]
TL     140042000   41400        1000     [16 positions][256 values]
`)}

How one round works. The state is 16 bytes. For each of the 4 columns:

- take the four state bytes that ShiftRows would move into this column
- look each one up in **its own table** \`T[round][position]\`. An entry is 4 bytes: what this byte gives to each of the 4 rows of the column after the key xor, the S-box and MixColumns
- combine the four entries with \`XT\`, byte by byte. That is the xor of MixColumns

Nine rounds do that. The tenth has no MixColumns in AES, so it is one lookup per byte in \`TL\`, and what comes out is the real ciphertext.

Round \`r\`, position \`p\`: its table starts at file offset \`D400 + (r * 16 + p) * 400h\`. Entry \`x\` is the 4 bytes at \`+ 4 * x\`.
`},{kind:`quiz`,title:`Why not just read it`,question:`The first-round table takes the plain input byte, with no scrambling on the way in. Its entry for input 0 was built from S[0 ^ k]. Why can’t you look that entry up and get k?`,options:[`The entry is F(2·S[k]), F(S[k]), F(S[k]), F(3·S[k]): scrambled on the way out with a shuffle F that is in no table by itself`,`The table is encrypted and decrypted at run time`,`The S-box was replaced by a different one`,`You can: this white box is broken by reading T[0][0][0]`],answer:0,explain:`Input scrambling is missing in round 0 because the input is plain. Output scrambling is there. To read the key from the tables you would first have to recover F, from the structure of XT. That attack exists (Billet, Gilbert and Ech-Chatbi, 2004) and it is real algebra. There is a much lazier way.`},{kind:`read`,title:`The last two rounds of AES`,tldr:`A one-byte change before the last MixColumns becomes exactly four changed output bytes. Earlier: all sixteen. Later: one.`,body:`
You need three facts about AES, and only about its end.

**A round** is four steps on the 16-byte state: SubBytes (S-box on every byte), ShiftRows (move bytes between columns), MixColumns (mix the 4 bytes of each column), AddRoundKey (xor a round key). **The last round has no MixColumns.**

Now follow one wrong byte. Say a single state byte is wrong going into round 9, the last full round:

${n(`
round 9   SubBytes     still 1 wrong byte (a different wrong value)
          ShiftRows    still 1, maybe in another column
          MixColumns   4 wrong bytes: the whole column
          AddRoundKey  4
round 10  SubBytes     4
          ShiftRows    4, now one in each column
          AddRoundKey  4 wrong bytes in the output
`)}

MixColumns is the only step that spreads. One pass: 1 becomes 4. Two passes: 4 becomes 16.

So where the error enters decides what you see:

- before the last MixColumns: **4** output bytes change
- one round earlier: **all 16**
- after the last MixColumns: **1**

And MixColumns spreads in a fixed way. If the wrong byte is in row 0 and its error after the S-box is \`d\`, the column's errors are \`2·d, d, d, 3·d\` (multiplication in AES's field, \`gmul\` in the scripts). Row 1: \`3·d, 2·d, d, d\`. Row 2: \`d, 3·d, 2·d, d\`. Row 3: \`d, d, 3·d, 2·d\`.

In the white box you make a byte wrong by breaking a table. The tables count from 0, so \`T[7]\` is round 8: what it writes is the state going into round 9, the last one with MixColumns. Each of its entries has 4 bytes, one per row. Change byte \`row\` in **every** entry of one table \`T[7][p]\` and you have a guaranteed one-byte error in that row, whatever the input was.

This script does exactly that, in a copy of the program:

${n(e)}
`},{kind:`hex`,title:`Break it on purpose`,intro:"Run `python wbaes64_poke.py wbaes64.exe ROUND POSITION ROW` and count. Answers in hex.",rounds:[{ask:"`ROUND 8, POSITION 0, ROW 0`: how many output bytes change?",answer:`1`,hint:`T[8] is the last table with MixColumns in it. An error in what it writes only goes through the last round, which does not spread.`},{ask:"`ROUND 7, POSITION 0, ROW 0`: how many?",answer:`4`,hint:`The script prints the count and the positions.`},{ask:"`ROUND 6, POSITION 0, ROW 0`: how many?",answer:`10`,hint:"All of them. Sixteen is `10` in hex."},{ask:"Round 7 again, position 0, row 0. The first output byte was `A2`. What is it now?",answer:`63`,hint:"First byte of the line that starts with `bad`."},{ask:"The four changed positions are 0, 7, 10 and 13 (decimal). `ROUND 7, POSITION 5, ROW 2` changes four others. The lowest of them?",answer:`2`,hint:`Run it. The pattern is always one byte in each column of the output.`}],win:`Round 7 is the sweet spot: four bytes, and you know which four belong together. Now turn wrong bytes into key bytes.`},{kind:`read`,title:`The equation`,tldr:`For each changed output byte: S⁻¹(good ^ k) ^ S⁻¹(bad ^ k) must equal the error MixColumns put there. Only few k fit.`,body:`
The last round, for one output byte:

${n(`
output = S[state] ^ k            k: a byte of the last round key
`)}

Turn it around: \`state = S⁻¹(output ^ k)\`. You have two outputs for the same input, the good one and the bad one. So the error in the state before the last round is:

${n(`
S⁻¹(good ^ k) ^ S⁻¹(bad ^ k)  =  error in that state byte
`)}

You do not know \`k\`. You do not know the error either. But you know its **shape**: the four errors of the column are \`2·d, d, d, 3·d\` for one unknown \`d\` (fault in row 0). One \`d\`, four equations, four key bytes.

Your run from the last step, fault in row 0, changed positions 0, 13, 10, 7 (rows 0, 1, 2, 3 of the column):

${n(`
row  position  good  bad   must equal
0    0         A2    63    2·d
1    13        21    4E    d
2    10        4D    3C    d
3    7         8E    D5    3·d
`)}

Try every \`d\` from 1 to 255. For each one, look for key bytes that fit each row. Most \`d\` fail in at least one row. The ones that survive give candidates for the four key bytes.

The real answer, so you can check your code: \`d = 39\`, key bytes \`25, 84, AE, 3B\`. Row 0: \`S⁻¹(A2 ^ 25) ^ S⁻¹(63 ^ 25) = EA ^ 98 = 72\`, and \`2·39 = 72\`.

One fault leaves **256** candidates for these four key bytes, out of 4 billion. A second fault in the same byte with a different error leaves another set. Intersect them: **one** candidate left.

Four columns, so four such groups cover all 16 bytes of the last round key.

The starter runs the faults and intersects the sets. You write the middle: the candidates for one fault.

${n(t)}
`},{kind:`hex`,title:`The last round key`,intro:`From your script. It makes 128 faulty copies of the program, runs each once, and solves.`,rounds:[{ask:`How many of the 128 faulty runs show the four-byte pattern? (hex)`,answer:`80`,hint:"All of them: 128 is `80` in hex. Every fault is in a `T[7]` table, on purpose."},{ask:`The last round key, 32 hex digits?`,answer:`2517E7B43666773BF75DAE032A8437C8`,hint:"It starts with `25` and its bytes at positions 13, 10 and 7 are `84`, `AE`, `3B`."}],win:`Sixteen bytes that were in no table and never in memory. One step left: this is the key of round 10, not the key of the cipher.`},{kind:`read`,title:`Back through the key schedule`,tldr:`AES-128 makes its eleven round keys from the key with a recipe that runs just as well backwards.`,body:`
AES-128 expands its 16-byte key into 11 round keys, 44 words of 4 bytes. Words 0 to 3 are the key itself. Every later word is:

${n(`
w[i] = w[i-4] ^ w[i-1]                     normally
w[i] = w[i-4] ^ g(w[i-1])                  when i is a multiple of 4
`)}

\`g\` rotates the word by one byte, sends each byte through the S-box, and xors a round constant into the first byte.

Nothing in there is one-way. Move \`w[i-4]\` to the left side:

${n(`
w[i-4] = w[i] ^ w[i-1]          (or ^ g(w[i-1]))
`)}

Start with words 40 to 43, your last round key, and walk down to 0. \`master_key()\` in the script does it. That is why any single round key of AES-128 is as good as the key.

This also means a white box cannot hide the key by hiding only round 0. Whoever gets one round key has all of them.
`},{kind:`hex`,title:`The key, and the proof`,intro:"kestrel pulled one block out of a BlinkVault file: `F9BA91E956310C724FC89D541A245C48`. Decrypt it with your key (any AES-128 will do: one block, ECB, no padding).",rounds:[{ask:`The AES key, 32 hex digits?`,answer:`0F5FCB1EEDAFA68252C07A4B88D3A31C`,hint:"The script prints it on the line `AES key`. Check: encrypting sixteen zero bytes with it gives `A2C01D17…`, what the program prints."},{ask:`The 16 letters the block decrypts to?`,answer:`OFFBY1 owns you!`,hint:"With the `cryptography` package: `Cipher(algorithms.AES(key), modes.ECB()).decryptor().update(block)`. Or encrypt your guess with `wbaes64.exe` and compare."}],win:`One key for every customer, and now it is in the channel. kestrel is already writing the vault reader.`},{kind:`read`,title:`What you can do now`,tldr:`You broke a cipher without understanding its tables. That is the point of fault attacks, and why real white boxes need more than scrambling.`,body:`
The method, for any table-based AES:

- **Find where the last rounds are.** You did it with the layout. Blind, you corrupt a different chunk of the data section in each run and keep the runs where exactly four output bytes change, one per column. The pattern tells you that you hit the right round.
- **Collect faulty outputs for one input.** Two per state byte is plenty.
- **Solve the last round key** with the equation, column by column.
- **Run the key schedule backwards.**

You never recovered \`F\`. You never decoded one table entry. The scrambling protects the values **inside**. A fault attack only looks at the plain output, and the tables compute plain AES in the end, so its errors have AES's shape.

The papers, if you want the originals:

- Chow, Eisen, Johnson, van Oorschot: “White-Box Cryptography and an AES Implementation” (SAC 2002). The design you just broke, with more encodings.
- Billet, Gilbert, Ech-Chatbi: “Cryptanalysis of a White Box AES Implementation” (SAC 2004). Reads the key out of the tables with algebra.
- Piret, Quisquater: “A Differential Fault Attack Technique against SPN Structures, with Application to the AES and Khazad” (CHES 2003), and Dusart, Letourneux, Vivolo: “Differential Fault Analysis on A.E.S” (2003). The fault maths, invented for smart cards.
- Bos, Hubain, Michiels, Teuwen: “Differential Computation Analysis: Hiding Your White-Box Designs is Not Enough” (CHES 2016). Side-channel attacks moved from hardware to software white boxes.

Tools that do all this for real targets: **Deadpool** and **JeanGrey** from the SideChannelMarvels project. Deadpool is a collection of public white boxes with their attacks, JeanGrey is a set of tools for fault attacks.

What real white boxes do against you:

- **External encodings.** Input and output are scrambled too, and the unscrambling happens somewhere else in the program. Then the output is not plain AES and the equation has nothing to hold on to, until you find the other half.
- **Fault detection.** Compute everything twice in different tables and compare, or mix the two results so that a fault in one poisons the output completely. Your four-byte pattern never shows.
- **Guards on the tables.** Checksums over the data section. You meet that game later in this act, in the mission “Guards guarding guards”.
- **No tables in a file.** The tables are generated at run time, or the cipher runs in a virtual CPU. Then you inject faults in memory with a debugger or an emulator instead of in the file.

Each of these costs you time. None changes the idea: make the cipher go wrong in a known place and listen to how it fails.
`}]};export{r as whitebox};