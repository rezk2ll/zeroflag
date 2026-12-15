// Act 3: porting. Proof: targets/solutions/test_timeclock64_ghidra.py, run in the lab VM: Ghidra 12.2's C for
// timeclock64.exe before and after naming (tests/fixtures/ghidra/timeclock64_before.c and _after.c; every C line quoted
// below is checked against them), and targets/tools/timeclock_keygen.py (printed below word for word) against the real
// program: serials for the VM's own machine ID typed into the registration box, serials for three other IDs with that ID
// written into the program's memory first, a serial for the wrong machine refused, the key file route.
// Not replayed: where the ID comes from (GetVolumeInformationA and "%08X" are read from the source of our target).
import { timeclockSerial } from '@/lib/checks'
import type { Mission } from '../types'

export const D03_ID = 'C0DE5EED'

export const d03: Mission = {
  id: 'd03',
  title: 'Keygen from pseudo-code',
  target: 'TimeClock 64',
  binary: 'timeclock64.exe',
  extras: ['timeclock_keygen.py'],
  minutes: 40,
  xp: 450,
  skills: ['keygenning', 'Python', 'porting C', '32-bit arithmetic', 'machine-locked serials'],
  brief: 'TimeClock locks its serial to the machine. Two routines, one custom alphabet, thirty lines of decompiler C. You port them to Python line by line and learn the four ways a port goes wrong.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'Machine ID',
      lines: [
        { who: 'kestrel', text: 'TimeClock 64. the registration box shows a **machine ID** and wants a serial made for that ID. a serial from my box is worthless on yours.' },
        { who: 'patchwork', text: 'so no serial to pass around. everyone needs the keygen.' },
        { who: 'mov_eax', text: 'which is the whole point of a keygen. the check is in the program, so the recipe is too. you already have half of it from WeekPlanner. get the other half out of Ghidra and into Python.' },
      ],
    },
    {
      kind: 'read',
      title: 'The shape',
      tldr: 'Same skeleton as WeekPlanner, so the names carry over. The serial is three pieces glued together.',
      body: `
Load \`timeclock64.exe\`, find “Wrong serial”, go one call up. It is the function you named \`CheckSerial\` in **Name things**, at another address: same struct, same helpers. Blinksoft copies its own code, and that is why naming pays twice. Put the same names on (same functions at new addresses: find each one bottom-up, as in **Name things**), call the two new helpers the serial maker calls \`NamePart\` (the first) and \`IdPart\` (the second), and open the serial maker:

\`\`\`c
void MakeSerial(char *out)
{
  uint a;
  char local_48 [40];
  a = NamePart();
  wsprintfA(out,"%lu",a);
  lstrcatA(out,"-TC-");
  IdPart(local_48);
  lstrcatA(out,local_48);
  return;
}
\`\`\`

A number from the name, the text \`-TC-\`, and a string made from something else. Before the \`wsprintfA\` signature was fixed, the first two lines read \`FUN_140001760();\` and \`wsprintfA(param_1,"%lu");\`: the varargs trap, third time. By now you fix it before you read anything.

\`NamePart\` is WeekPlanner’s loop: capitals, skip spaces, \`character * K - 1\`, summed. K comes from the same product table, and this program asks for the row \`TC\`: \`3E9\`.

New is \`IdPart\`. Its input is the global at \`140015040\` (name it \`g_id\`, type \`char[16]\`), the same global the dialog shows in its read-only box: the machine ID, 8 hex digits made at startup from the serial number of drive C:.
`,
    },
    {
      kind: 'read',
      title: 'IdPart, as Ghidra prints it',
      tldr: 'Five groups. Each starts from its own number, eats the ID one character at a time, then gives five letters, five bits each.',
      body: `
\`\`\`c
  lstrcpynA((LPSTR)local_28,g_id,0x10);
  ToUpper((char *)local_28);
  iVar3 = 0;
  while( true ) {
    uVar4 = iVar3 * 0x101 + 0x1505;
    bVar1 = local_28[0];
    pbVar2 = local_28;
    while (pbVar2 = pbVar2 + 1, bVar1 != 0) {
      uVar4 = (uint)pbVar2[-1] ^ uVar4 * 0x21;
      bVar1 = *pbVar2;
    }
    *out = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[uVar4 & 0x1f];
    out[1] = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[uVar4 >> 5 & 0x1f];
    out[2] = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[uVar4 >> 10 & 0x1f];
    out[3] = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[uVar4 >> 0xf & 0x1f];
    out[4] = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[uVar4 >> 0x14 & 0x1f];
    if (iVar3 == 4) break;
    out[5] = '-';
    out = out + 6;
    iVar3 = iVar3 + 1;
  }
  out[5] = '\\0';
\`\`\`

Read it from the outside in.

**The outer loop** runs \`iVar3\` from 0 to 4 and writes 5 characters and a dash each time: five groups.

**The start value** of a group is \`group * 0x101 + 0x1505\`. That is the only place the group number goes in, so every group hashes the same ID from a different start.

**The inner loop** is written the way only a decompiler writes: \`while (pbVar2 = pbVar2 + 1, bVar1 != 0)\` moves the pointer first and tests the previous character after, so the body uses \`pbVar2[-1]\`, “the one I just stepped over”. In human: for every character c of the ID, \`x = c ^ (x * 0x21)\`. Multiply by 33, XOR the character in. The oldest string hash there is.

**The five lines** take 5 bits of x at a time, lowest first, and use each as an index into a 32-character string. The programmer wrote a loop; the compiler unrolled it.

**The string** is the alphabet without \`I\`, \`O\`, \`0\` and \`1\`: 32 characters nobody can misread on the phone. An alphabet of 32 with 5-bit indexes is a home-made base32. You will see this in half the serial schemes out there.
`,
    },
    {
      kind: 'read',
      title: 'Four ways a port goes wrong',
      tldr: 'Width, precedence, signedness, and what the text really is. Every one gives a keygen that works for some inputs.',
      body: `
**1. Width.** \`uVar4\` is a \`uint\`: 32 bits, and \`x * 0x21\` overflows them after a few characters. C throws the top away silently. Python integers never overflow, so the port must throw it away itself: \`& 0xFFFFFFFF\` after every multiply or add that can grow. Forget it and the first groups come out right, the rest wrong.

**2. Precedence.** \`(uint)pbVar2[-1] ^ uVar4 * 0x21\` is \`c ^ (x * 0x21)\`, and \`uVar4 >> 5 & 0x1f\` is \`(x >> 5) & 0x1f\`. Ghidra prints the minimum of brackets and trusts you to know C’s table: \`*\` before \`>>\` before \`&\` before \`^\`. Python happens to agree on these. When unsure, add the brackets yourself.

**3. Signedness.** The character is read as \`byte\`, unsigned, 0 to 255. Had it said \`char\`, a character above 7F would be negative and the XOR would smear ones over the top bits. Port the type you see. In Python, \`.encode()\` gives unsigned bytes: right for this one.

**4. What the text is.** \`ToUpper\` only touches \`a\` to \`z\`. Python’s \`.upper()\` also changes \`é\` and \`ß\`, and \`.encode()\` makes two bytes of them where the program’s ANSI buffer holds one. For plain ASCII names they agree. A keygen is honest about that or it handles it.

Then test against the real thing, with more than one input. One accepted serial proves little: a wrong width passes for short names and fails for long ones.
`,
    },
    {
      kind: 'hex',
      title: 'One group by hand',
      intro: 'Machine ID `' + 'C0DE5EED' + '`, group 0. Hex answers unless asked otherwise.',
      rounds: [
        { ask: 'Group 0 starts at `1505`. What does group 3 start at?', answer: '1808', hint: '3 × 101 + 1505.' },
        { ask: 'Group 0, first character. `1505 × 21`?', answer: '2b5a5', hint: '21 hex is 33.' },
        { ask: 'XOR the first character of the ID in. `C` is `43`.', answer: '2b5e6', hint: 'Only the low byte changes: A5 XOR 43.' },
        { ask: 'After all eight characters x is `5E037E6`. Its lowest five bits, as a number in decimal?', answer: '6', hint: 'E6 is 1110 0110. The last five bits: 0 0110.' },
        { ask: 'Count from 0 in `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`. The first letter of the group?', answer: 'g', hint: 'A is 0.' },
      ],
      win: 'The group comes out as `G9PA8`. Four more with other start values and the ID part is done.',
    },
    {
      kind: 'read',
      title: 'The port',
      tldr: 'Thirty lines. Each one maps to a line of the C above.',
      body: `
\`timeclock_keygen.py\` (it is in the downloads of this mission, but type your own first):

\`\`\`python
# usage: python timeclock_keygen.py "Your Name" MACHINEID
# TimeClock 64 keygen, ported line by line from Ghidra's C. The machine ID is the 8 hex digits in the registration box.
import sys

K = 0x3E9                                            # the "TC" row of the product table
ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

def name_part(name):
    total = 0
    for c in name.upper().encode():
        if c != 0x20:
            total = (total + c * K - 1) & 0xFFFFFFFF  # the program counts in 32 bits
    return total

def id_part(machine_id):
    groups = []
    for g in range(5):
        x = g * 0x101 + 0x1505
        for c in machine_id.upper().encode():
            x = (c ^ x * 0x21) & 0xFFFFFFFF
        groups.append(''.join(ALPHABET[x >> shift & 0x1F] for shift in (0, 5, 10, 15, 20)))
    return '-'.join(groups)

def serial(name, machine_id):
    return '%u-TC-%s' % (name_part(name), id_part(machine_id))

if __name__ == '__main__':
    print(serial(sys.argv[1], sys.argv[2]))
\`\`\`

Run TimeClock, read the ID out of its box, and:

\`\`\`
python timeclock_keygen.py "kestrel" C0DE5EED
538531-TC-G9PA8-F9BAS-E9F5F-MZNLF-LZSF5
\`\`\`

The typed serial is put in capitals before the compare, so lower case goes through too.
`,
    },
    {
      kind: 'quiz',
      title: 'Spot the bug',
      question: 'A keygen without the `& 0xFFFFFFFF` in `id_part`. Which part of its output is still right?',
      options: [
        'Nothing. One missing mask ruins every character.',
        'All of it. The index is masked with `& 0x1F` anyway, and the shifts only reach bit 24.',
        'The first group, and the others by luck.',
      ],
      answer: 1,
      explain: 'A trick question with a point. The letters only ever use bits 0 to 24 of x, and bits above 31 can never flow down into them through multiply or XOR: carries go up. So this particular keygen survives the missing mask. Put a right shift, a division or a compare on the full value in the loop and it breaks. You mask because you should not have to prove this every time.',
    },
    {
      kind: 'serial',
      title: 'Keygen it',
      intro: 'kestrel’s box shows machine ID `C0DE5EED`. Serials for these names, for that machine.',
      names: ['kestrel', 'patchwork', '@handle'],
      serialFor: (n: string) => timeclockSerial(n, D03_ID),
      ignoreCase: true,
      hints: [
        'Name part: the WeekPlanner sum with K = `3E9`. `abc` gives `198195`.',
        'ID part for `C0DE5EED`: `G9PA8-F9BAS-E9F5F-MZNLF-LZSF5`. It is the same for every name.',
        'Glue: number, `-TC-`, ID part.',
      ],
      win: 'We wrote that ID into the running program and typed these serials: “Thank you for registering”. Now run it on your own box, read your ID, and register it with your own keygen.',
    },
    {
      kind: 'chat',
      title: 'Two down',
      lines: [
        { who: 'patchwork', text: 'the id part does not depend on the name. and the name part does not depend on the machine. so a serial for one name on my box gives me the id part for every name on my box.' },
        { who: 'mov_eax', text: 'good eye. two independent halves glued with a dash is a design mistake: one leaked serial per machine and anyone can swap the name half. a real lock mixes the inputs before hashing.' },
        { who: 'kestrel', text: 'three more Blinksoft products in that table. homework. next we stop doing this by hand and make the tools work for us.' },
      ],
    },
  ],
}
