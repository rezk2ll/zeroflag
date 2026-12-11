import crewKeyText from '../../targets/solutions/rsalic64_crewkey.py?raw'
// Checks for work done on the real practice programs. Everything runs in the browser.

/** file offset of a virtual address in a 64-bit PE, or -1 */
export function vaToOffset(f: Uint8Array, va: number): number {
  if (f.length < 0x200 || f[0] !== 0x4d || f[1] !== 0x5a) return -1
  const dv = new DataView(f.buffer, f.byteOffset, f.byteLength)
  const pe = dv.getUint32(0x3c, true)
  if (pe + 0x108 > f.length || dv.getUint32(pe, true) !== 0x4550) return -1
  const nsec = dv.getUint16(pe + 6, true)
  const opt = pe + 24
  const base = Number(dv.getBigUint64(opt + 24, true))
  const rva = va - base
  let s = opt + dv.getUint16(pe + 20, true)
  for (let i = 0; i < nsec && s + 40 <= f.length; i++, s += 40) {
    const vsize = dv.getUint32(s + 8, true)
    const vaddr = dv.getUint32(s + 12, true)
    const rsize = dv.getUint32(s + 16, true)
    const raw = dv.getUint32(s + 20, true)
    if (rva >= vaddr && rva < vaddr + Math.max(vsize, rsize)) return rva - vaddr < rsize ? raw + rva - vaddr : -1
  }
  return -1
}

const hx = (n: number) => n.toString(16).toUpperCase()
const eq = (f: Uint8Array, off: number, bytes: number[]) => bytes.every((b, i) => f[off + i] === b)

/**
 * reverseme64.exe, mission "The keyfile gate": with no Keyfile.dat, the program must reach the goodboy.
 * We follow the code from the instruction after CreateFileA (rax = -1) through compares, nops and jumps.
 */
export function checkReversemePatch(f: Uint8Array): string | null {
  const AFTER_CALL = 0x140001040
  const BADBOY1 = 0x140001046
  const GOODBOY = 0x1400010df
  const call = vaToOffset(f, 0x14000103a)
  if (call < 0 || !eq(f, call, [0xff, 0x15]) || !eq(f, vaToOffset(f, GOODBOY), [0x48, 0x8d, 0x15]))
    return 'This is not reverseme64.exe (or the part around the check is damaged). Start again from a fresh copy from the Vault.'
  let va = AFTER_CALL
  let zf: boolean | null = null // unknown until a compare
  for (let n = 0; n < 64; n++) {
    if (va === GOODBOY) return null
    const o = vaToOffset(f, va)
    if (o < 0) return `Your patch sends the program to ${hx(va)}, which is outside its code.`
    if (eq(f, o, [0x48, 0x83, 0xf8, 0xff])) {
      zf = true // rax is -1: no keyfile
      va += 4
    } else if (f[o] === 0x90) va += 1
    else if (f[o] === 0xeb) va += 2 + ((f[o + 1] << 24) >> 24)
    else if (f[o] === 0xe9) va += 5 + (f[o + 1] | (f[o + 2] << 8) | (f[o + 3] << 16) | (f[o + 4] << 24))
    else if (f[o] === 0x74 || f[o] === 0x75) {
      if (zf === null) return `The jump at ${hx(va)} depends on a compare that is gone, so it is a gamble. Use a plain jmp.`
      const taken = f[o] === 0x74 ? zf : !zf
      va += 2 + (taken ? (f[o + 1] << 24) >> 24 : 0)
    } else if (va === BADBOY1 && eq(f, o, [0x48, 0x8d, 0x15]))
      return n <= 2 && eq(f, vaToOffset(f, AFTER_CALL), [0x48, 0x83, 0xf8, 0xff, 0x75, 0x09])
        ? 'This is the unpatched program. Did you save with Ctrl+P → Patch File, and pick the new file?'
        : 'Without a keyfile this still runs into the first badboy at 140001046.'
    else if (va === 0x14000104f)
      return 'You got past the first check, but now the program reads a keyfile that does not exist and fails at the next check. Jump all the way to the goodboy.'
    else return `After your patch the program arrives at ${hx(va)}, and that is not the goodboy (1400010DF). Check where your jump lands.`
  }
  return 'Your patch makes the program jump in circles.'
}

/** reverseme64.exe's own rules for Keyfile.dat: at least 16 bytes, and 8 or more 'G' before the first zero byte. */
export function checkKeyfile(f: Uint8Array): string | null {
  if (f.length >= 2 && f[0] === 0x4d && f[1] === 0x5a) return 'That is a program. I need the Keyfile.dat you made.'
  if (f.length < 16) return `The program reads ${f.length} byte${f.length === 1 ? '' : 's'} and wants more. Look at the compare right after ReadFile.`
  let gs = 0
  for (let i = 0; i < Math.min(f.length, 70) && f[i] !== 0; i++) if (f[i] === 0x47) gs++
  if (gs < 8) return `Long enough, but the counting loop only finds ${gs} of the character it counts. It wants more.`
  return null
}

/** keygenme64.exe's serial algorithm */
export function keygenmeSerial(name: string): string {
  let v = 0
  for (let i = 0; i < name.length; i++) {
    const c = name.charCodeAt(i) & 0xff
    v = (v + c * c + (c >> 1)) >>> 0
  }
  v = (Math.imul(v, name.length) ^ 0x151) >>> 0
  return `${v}-${(name.length * 100).toString(16).toUpperCase()}`
}

/**
 * vmcrack64.exe, mission "Break a VM": the serial its virtual CPU accepts for a name (3 to 32 characters).
 * The same steps as targets/solutions/vmcrack64_keygen.py, in 32-bit arithmetic.
 */
export function vmcrackSerial(name: string): string {
  const rol = (v: number, n: number) => ((v << n) | (v >>> (32 - n))) >>> 0
  let h = 0x5eed1234
  for (let i = 0; i < name.length; i++) {
    h = (h ^ (name.charCodeAt(i) & 0xff)) >>> 0
    h = rol(h, 5)
    h = Math.imul(h, 0x01000193) >>> 0
    h = (h + i) >>> 0
  }
  const s0 = (rol((Math.imul(h, 0x9e3779b1) - 0x1337c0de) >>> 0, 25) ^ h) >>> 0
  const s1 = (((0x7a69f00d ^ rol(h, 11)) >>> 0) + s0) >>> 0
  const h8 = (v: number) => v.toString(16).toUpperCase().padStart(8, '0')
  return `${h8(s0)}-${h8(s1)}`
}

/**
 * vmlock64.exe, mission "Break a better VM": the serial its virtual CPU accepts for a name (3 to 32 characters).
 * The same steps as targets/solutions/vmlock64_keygen.py. A5E2A705h is the inverse of 10DCDh modulo 2^32.
 */
export function vmlockSerial(name: string): string {
  const rol = (v: number, n: number) => ((v << n) | (v >>> (32 - n))) >>> 0
  let h = 0xc0ffee11
  for (let i = 0; i < name.length; i++) h = Math.imul((rol((h ^ (name.charCodeAt(i) & 0xff)) >>> 0, 9) + i) >>> 0, 0x045d9f3b) >>> 0
  const s0 = Math.imul((((0x5a17c3e1 ^ rol(h, 13)) >>> 0) - h) >>> 0, 0xa5e2a705 | 0) >>> 0
  const s1 = (rol((s0 + Math.imul(h, 3)) >>> 0, 27) ^ s0) >>> 0
  const h8 = (v: number) => v.toString(16).toUpperCase().padStart(8, '0')
  return `${h8(s0)}-${h8(s1)}`
}

/**
 * mbacheck64.exe, mission "Arithmetic that lies": the serial for a name (3 to 32 characters).
 * The same steps as targets/solutions/mbacheck64_keygen.py.
 */
export function mbaSerial(name: string): string {
  const rol = (v: number, n: number) => ((v << n) | (v >>> (32 - n))) >>> 0
  let h = 0x811c9dc5
  for (let i = 0; i < name.length; i++) h = (Math.imul(rol((h ^ (name.charCodeAt(i) & 0xff)) >>> 0, 11), 0x01000193) + 0x9e37) >>> 0
  const a = (((0x0defaced ^ rol(h, 7)) >>> 0) - h) >>> 0
  const b = (0x5ec0de42 - 0x1337 - 2 * h + a) >>> 0
  const h8 = (v: number) => v.toString(16).toUpperCase().padStart(8, '0')
  return `${h8(a)}-${h8(b)}`
}

/**
 * opaque64.exe, mission "Opaque": the serial for a name (3 to 32 characters).
 * The same steps as targets/solutions/opaque64_keygen.py, including the branch that only looks opaque.
 */
export function opaqueSerial(name: string): string {
  const rol = (v: number, n: number) => ((v << n) | (v >>> (32 - n))) >>> 0
  let h = 0x1509
  for (let i = 0; i < name.length; i++) h = (Math.imul(h, 33) ^ (name.charCodeAt(i) & 0xff)) >>> 0
  const k = (Math.imul(h, h) >>> 0) % 7 === 3 ? 0x7a69c0de : 0x1f2e3d4c
  const a = (rol(h, 9) ^ k) >>> 0
  const b = (Math.imul(a, 0x2545f491) + rol(h, 25)) >>> 0
  const h8 = (v: number) => v.toString(16).toUpperCase().padStart(8, '0')
  return `${h8(a)}-${h8(b)}`
}

/**
 * opaque64.exe, mission "Opaque": the three proven-dead branches must be plain jumps, and the rest untouched.
 * Returns null when right, or a message that helps.
 */
export function checkOpaquePatch(f: Uint8Array): string | null {
  const o = (va: number) => vaToOffset(f, va)
  const hash = o(0x1400012cf)
  if (o(0x1400011fc) < 0 || hash < 0 || !eq(f, hash, [0xb8, 0x09, 0x15, 0x00, 0x00]) || !eq(f, o(0x1400011f3), [0x89, 0xd8, 0xf7, 0xd0, 0x0f, 0xaf, 0xc3, 0xa8, 0x01]))
    return 'This is not opaque64.exe (or the code around the check is damaged). Start again from a fresh copy from the Vault.'
  if (!eq(f, o(0x140001211), [0x69, 0xc0, 0xb7, 0x6d, 0xdb, 0xb6, 0x05, 0xdb, 0xb6, 0x6d, 0xdb, 0x3d, 0x25, 0x49, 0x92, 0x24]) || !eq(f, o(0x14000122c), [0x44, 0x0f, 0x42, 0xf8]))
    return 'You changed the compare or the cmovb at 14000122C. That decision is real: patchwork’s key depends on it. Start again from the original.'
  if (!eq(f, o(0x14000127a), [0x75, 0x33]) || !eq(f, o(0x1400012a8), [0x41, 0x39, 0xfe, 0x40, 0x0f, 0x94, 0xc6]))
    return 'You changed one of the two real compares (14000127A or 1400012A8). The program would now accept wrong serials. Start again from the original.'
  const dead: [number, number, number][] = [
    [0x1400011fc, 0x74, 0x0e],
    [0x140001248, 0x75, 0x11],
    [0x140001296, 0x74, 0x0e],
  ]
  const still = dead.filter(([va, old, dist]) => f[o(va)] === old && f[o(va) + 1] === dist)
  if (still.length === 3) return 'This is the unpatched program. Did you save with Ctrl+P → Patch File, and pick the new file?'
  for (const [va, , dist] of dead) {
    const at = o(va)
    if (f[at] === 0xeb && f[at + 1] === dist) continue
    if (still.some((d) => d[0] === va)) return `The branch at ${hx(va)} is still conditional. You proved it always jumps: make it a plain jmp (first byte EB).`
    return `The bytes at ${hx(va)} are not a jump to the same place any more. It must be EB ${dist.toString(16).toUpperCase().padStart(2, '0')}.`
  }
  return null
}

/**
 * flat64.exe, mission "Flattened": the serial for a name (3 to 32 characters).
 * The same steps as targets/solutions/flat64_keygen.py.
 */
export function flatSerial(name: string): string {
  const rol = (v: number, n: number) => ((v << n) | (v >>> (32 - n))) >>> 0
  let h = 0x2f6b8a91
  for (let i = 0; i < name.length; i++) {
    h = Math.imul((h ^ (name.charCodeAt(i) & 0xff)) >>> 0, 0x01000193) >>> 0
    h = i & 1 ? (rol(h, 5) + i) >>> 0 : (h ^ (h >>> 13)) >>> 0
  }
  const a = (rol(h, 7) ^ 0x0ff5e7ed) >>> 0
  const b = Math.imul((a + h) >>> 0, 0x9e3779b1 | 0) >>> 0
  const h8 = (v: number) => v.toString(16).toUpperCase().padStart(8, '0')
  return `${h8(a)}-${h8(b)}`
}

/** the crew key of the mission "Why keygens died", read from the file the lesson hands out */
const crewNumber = (name: string) => {
  const m = new RegExp(name + ' = int\\(([^)]*?), 16\\)').exec(crewKeyText)
  if (!m) throw new Error('crew key: ' + name + ' not found')
  return BigInt('0x' + m[1].replace(/[^0-9A-Fa-f]/g, ''))
}
const CREW_N = crewNumber('N')
const CREW_D = crewNumber('D')

const modpow = (base: bigint, exp: bigint, mod: bigint) => {
  let r = 1n
  let b = base % mod
  for (let e = exp; e > 0n; e >>= 1n) {
    if (e & 1n) r = (r * b) % mod
    b = (b * b) % mod
  }
  return r
}

/**
 * rsalic64.exe, mission "Why keygens died": the licence for a name (3 to 32 characters), signed with the crew key.
 * The same steps as targets/solutions/rsalic64_sign.py.
 */
export function rsaLicence(name: string): string {
  const bytes = [0x00, 0x01, ...Array(125 - name.length).fill(0xff), 0x00, ...[...name].map((c) => c.charCodeAt(0) & 0xff)]
  const block = BigInt('0x' + bytes.map((b) => b.toString(16).padStart(2, '0')).join(''))
  return modpow(block, CREW_D, CREW_N).toString(16).toUpperCase().padStart(256, '0')
}

/**
 * rsalic64.exe, mission "Why keygens died": the 128 bytes of the modulus must be the crew's N, and the check untouched.
 * Returns null when right, or a message that helps.
 */
export function checkRsaPatch(f: Uint8Array): string | null {
  const key = vaToOffset(f, 0x14000f0a0)
  const code: [number, number[]][] = [
    [0x140001132, [0xe8, 0x59, 0x00, 0x00, 0x00]],
    [0x140001315, [0xe8, 0x36, 0x00, 0x00, 0x00]],
    [0x1400013a1, [0x41, 0xbf, 0x01, 0x00, 0x01, 0x00]],
    [0x140001470, [0x4c, 0x8d, 0x0d, 0x29, 0xdc, 0x00, 0x00]],
  ]
  if (key < 0 || vaToOffset(f, 0x1400013a1) < 0 || !eq(f, vaToOffset(f, 0x1400013a1), code[2][1]))
    return 'This is not rsalic64.exe (or its RSA code is damaged). Start again from a fresh copy from the Vault.'
  for (const [va, bytes] of code)
    if (!eq(f, vaToOffset(f, va), bytes)) return `The code at ${hx(va)} was changed. This crack removes no check: only the 128 key bytes change. Start again from the original.`
  if (!eq(f, vaToOffset(f, 0x14000132f), [0x85, 0xc0, 0x41, 0x0f, 0x94, 0xc6]))
    return 'The compare after memcmp (14000132F) was changed. Leave it: with the crew key in place it passes on its own.'
  let n = 0n
  for (let i = 127; i >= 0; i--) n = (n << 8n) | BigInt(f[key + i])
  if (n === CREW_N) return null
  let reversed = 0n
  for (let i = 0; i < 128; i++) reversed = (reversed << 8n) | BigInt(f[key + i])
  if (reversed === CREW_N) return 'The crew key is there, but backwards. The program stores N lowest byte first: use byte order "little".'
  if (eq(f, key, [0x5d, 0xe3, 0x0e, 0x0a, 0xca, 0xfc, 0x66, 0xb7])) return 'The key at 14000F0A0 is still Blinksoft’s. Did you upload the new file?'
  return 'The 128 bytes at 14000F0A0 are neither Blinksoft’s key nor the crew’s. Check that you wrote all 128 bytes of the crew N at file offset D8A0.'
}

const GUARD_PARAMS: [number, number, number][] = [
  [0x6a09e667, 5, 0x9e37],
  [0xbb67ae85, 7, 0x7f4a],
  [0x3c6ef372, 3, 0x1b87],
  [0xa54ff53a, 11, 0x85eb],
]
const GUARD_FNS = [0x140001000, 0x1400010e0, 0x1400011c0, 0x1400012a0]
/** where each guard is called from */
const GUARD_SITES = [0x14000190a, 0x140001a2d, 0x1400019a7, 0x1400019cf]
const RETURNS_ZERO = [
  [0x31, 0xc0, 0xc3],
  [0x33, 0xc0, 0xc3],
  [0x48, 0x31, 0xc0, 0xc3],
  [0xb8, 0x00, 0x00, 0x00, 0x00, 0xc3],
]
const ZEROED_CALL = [
  [0x31, 0xc0, 0x90, 0x90, 0x90],
  [0x33, 0xc0, 0x90, 0x90, 0x90],
  [0x90, 0x90, 0x90, 0x31, 0xc0],
  [0x90, 0x90, 0x90, 0x33, 0xc0],
  [0xb8, 0x00, 0x00, 0x00, 0x00],
]

/** the checksum a guard of guard64.exe computes over a region */
export function guardSum(bytes: Uint8Array, guard: number): number {
  const [seed, rot, add] = GUARD_PARAMS[guard]
  let s = seed
  for (const b of bytes) {
    s = (((s << rot) | (s >>> (32 - rot))) ^ b) >>> 0
    s = (s + add) >>> 0
  }
  return s
}

/**
 * guard64.exe, mission "Guards guarding guards": the crew key must be in, and every guard result that reaches the
 * check must be 0. Works out each guard from the file the way the guard does it at run time, so stubs, a fixed
 * table and a mix of both all count. Returns null when right, or a message that helps.
 */
export function checkGuardPatch(f: Uint8Array): string | null {
  const dv = new DataView(f.buffer, f.byteOffset, f.byteLength)
  const table = vaToOffset(f, 0x140015000)
  const key = vaToOffset(f, 0x14000f000)
  if (table < 0 || key < 0 || !eq(f, vaToOffset(f, 0x1400019c4), [0x41, 0xb8, 0x01, 0x00, 0x01, 0x00]))
    return 'This is not guard64.exe (or its licence check is damaged). Start again from a fresh copy from the Vault.'
  let n = 0n
  for (let i = 127; i >= 0; i--) n = (n << 8n) | BigInt(f[key + i])
  if (n !== CREW_N) {
    if (eq(f, key, [0x5d, 0xe3, 0x0e, 0x0a, 0xca, 0xfc, 0x66, 0xb7])) return 'The key at 14000F000 is still Blinksoft’s. Swap it first: the crack is the crew key, the guards are only in the way.'
    return 'The 128 bytes at 14000F000 are not the crew key. Write the crew N there, lowest byte first.'
  }
  for (let g = 0; g < 4; g++) {
    const site = vaToOffset(f, GUARD_SITES[g])
    if (ZEROED_CALL.some((p) => eq(f, site, p))) continue // the call was replaced by "eax = 0"
    if (f[site] !== 0xe8 || GUARD_SITES[g] + 5 + dv.getInt32(site + 1, true) !== GUARD_FNS[g])
      return `I can’t follow your patch at ${hx(GUARD_SITES[g])}. Leave the call as it is and deal with the guard itself.`
    const fn = vaToOffset(f, GUARD_FNS[g])
    if (RETURNS_ZERO.some((p) => eq(f, fn, p))) continue // the guard was stubbed
    const rva = dv.getUint32(table + 12 * g, true)
    const len = dv.getUint32(table + 12 * g + 4, true)
    const start = vaToOffset(f, 0x140000000 + rva)
    if (start < 0 || start + len > f.length) return `Row ${g + 1} of the table at 140015000 points outside the file. The guard at ${hx(GUARD_FNS[g])} would crash.`
    const got = guardSum(f.subarray(start, start + len), g)
    const want = dv.getUint32(table + 12 * g + 8, true)
    if (got !== want)
      return `The guard at ${hx(GUARD_FNS[g])} still fires. It checksums ${len} bytes from ${hx(0x140000000 + rva)}, gets ${hx(got)} in your file and expects ${hx(want)}. Something in that region changed.`
  }
  return null
}

const rol32 = (v: number, n: number) => ((v << n) | (v >>> (32 - n))) >>> 0
/** the six keys of anchor64.exe: in no file, only in a licence xored with the right machine's hashes (targets/anchor_gen.py) */
const ANCHOR_KEYS = [0x4b1d0ff5, 0xc0deba5e, 0x0ffb1a5e, 0x5eedface, 0x7a11b0a7, 0x1ceb00da]

/**
 * anchor64.exe, mission "Denuvo-style: bound to the machine": the export code the program prints for a word
 * when every key is right. The same maths as export() in targets/anchor_gen.py (the bytecode, written out).
 */
export function anchorExport(word: string): string {
  const k = ANCHOR_KEYS
  let r = k[2]
  for (const ch of [...word].slice(0, 32)) r = rol32((Math.imul((r ^ (ch.charCodeAt(0) & 0xff)) >>> 0, 0x01000193) + k[3]) >>> 0, 5)
  const v = (r ^ rol32(k[3], 11)) >>> 0
  const a = (v ^ k[4]) >>> 0
  let b = Math.imul((rol32(v, 9) + k[5]) >>> 0, 0x85ebca6b) >>> 0
  b = (b ^ (b >>> 13)) >>> 0
  return hx(a).padStart(8, '0') + '-' + hx(b).padStart(8, '0')
}

/**
 * trigger64.exe, mission "Triggers": the session digest for workload.txt when no trigger fires.
 * 2FD09796 is the digest of the 900 results (run() in targets/trig_gen.py); the name is mixed in last.
 */
export function triggerDigest(name: string): string {
  let d = 0x2fd09796
  for (const ch of name) d = Math.imul((d ^ (ch.charCodeAt(0) & 0xff)) >>> 0, 0x01000193) >>> 0
  return hx(d).padStart(8, '0')
}
