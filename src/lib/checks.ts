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

// ---- OFFVM, mission "Build a VM": the same machine as targets/src/vmhost64.c and targets/solutions/offvm.py ----
const OFFVM_OPERAND = [0, 4, 1, 0, 0, 0, 0, 0, 1, 1, 1, 2, 2, 2, 0, 0]

function offvmMap(seed: number): number[] {
  const perm = Array.from({ length: 16 }, (_, i) => i)
  let x = seed >>> 0
  for (let i = 15; i > 0; i--) {
    x = (Math.imul(x, 1103515245) + 12345) >>> 0
    const j = (x >>> 16) % (i + 1)
    ;[perm[i], perm[j]] = [perm[j], perm[i]]
  }
  return perm
}

/** plain bytecode from a file: unseals an OVM1 container. Throws the host's error text. */
function offvmLoad(data: Uint8Array): Uint8Array {
  if (data.length > 1034) throw new Error('program too long')
  if (data.length < 4 || data[0] !== 0x4f || data[1] !== 0x56 || data[2] !== 0x4d || data[3] !== 0x31) return data
  if (data.length < 10) throw new Error('container length is wrong')
  const seed = (data[4] | (data[5] << 8) | (data[6] << 16) | (data[7] << 24)) >>> 0
  const n = data[8] | (data[9] << 8)
  if (data.length !== 10 + n) throw new Error('container length is wrong')
  const perm = offvmMap(seed)
  const body = new Uint8Array(n)
  let key = (seed ^ 0xa5) & 0xff
  for (let i = 0; i < n; i++) {
    body[i] = data[10 + i] ^ key
    key = (key + body[i] + 0x3d) & 0xff
  }
  for (let pc = 0; pc < n; ) {
    if (body[pc] > 15) throw new Error(`bad opcode ${hx(body[pc]).padStart(2, '0')} at ${hx(pc)}`)
    body[pc] = perm[body[pc]]
    pc += 1 + OFFVM_OPERAND[body[pc]]
  }
  return body
}

/** what vmhost64.exe prints for a program file, a name and a serial */
export function offvmRun(file: Uint8Array, name: string, a: number, b: number): string {
  try {
    const code = offvmLoad(file)
    const chars = [...name].map((c) => c.charCodeAt(0) & 0xff)
    const stk: number[] = []
    const reg = [0, 0, 0, 0]
    const inp = [chars.length, a >>> 0, b >>> 0]
    let pc = 0
    let at = 0
    const pop = () => {
      if (!stk.length) throw new Error(`stack underflow at ${hx(at)}`)
      return stk.pop()!
    }
    const push = (v: number) => {
      if (stk.length === 16) throw new Error(`stack overflow at ${hx(at)}`)
      stk.push(v >>> 0)
    }
    const fetch = (n: number) => {
      if (pc + n > code.length) throw new Error(`ran off the end at ${hx(at)}`)
      let v = 0
      for (let i = n - 1; i >= 0; i--) v = v * 256 + code[pc + i]
      pc += n
      return v
    }
    for (let steps = 1; ; steps++) {
      if (steps > 100000) throw new Error('step limit')
      at = pc
      const op = fetch(1)
      if (op > 15) throw new Error(`bad opcode ${hx(op).padStart(2, '0')} at ${hx(at)}`)
      if (op === 0) {
        const r = pop()
        return `halt ${hx(r).padStart(8, '0')}: ${r === 1 ? 'accepted' : 'rejected'}`
      } else if (op === 1) push(fetch(4))
      else if (op === 2) push(inp[fetch(1) % 3])
      else if (op === 3) {
        const i = pop()
        push(i < chars.length ? chars[i] : 0)
      } else if (op >= 4 && op <= 7) {
        const y = pop()
        const x = pop()
        push(op === 4 ? x + y : op === 5 ? x - y : op === 6 ? x ^ y : Math.imul(x, y))
      } else if (op === 8) {
        const n = fetch(1) & 31
        const v = pop()
        push(n ? (v << n) | (v >>> (32 - n)) : v)
      } else if (op === 9) push(reg[fetch(1) & 3])
      else if (op === 10) {
        const r = fetch(1) & 3
        reg[r] = pop()
      } else if (op === 14) {
        const v = pop()
        push(v)
        push(v)
      } else if (op === 15) {
        const y = pop()
        const x = pop()
        push(x === y ? 1 : 0)
      } else {
        let rel = fetch(2)
        if (rel & 0x8000) rel -= 0x10000
        if (op === 11 || (pop() === 0) === (op === 12)) {
          pc += rel
          if (pc < 0 || pc > code.length) throw new Error(`jump out of the program at ${hx(at)}`)
        }
      }
    }
  } catch (e) {
    return `vm error: ${(e as Error).message}`
  }
}

/** the serial the check program of the mission must accept */
export function offvmSerial(name: string): [number, number] {
  let h = 0x1337c0de
  for (const ch of name) {
    const v = (h ^ (ch.charCodeAt(0) & 0xff)) >>> 0
    h = ((((v << 5) | (v >>> 27)) >>> 0) + 0x9e3779b9) >>> 0
  }
  return [h, Math.imul((h ^ 0x0ffb10c5) >>> 0, 0x01000193) >>> 0]
}

const OFFVM_NAMES = ['kestrel', 'mov_eax', 'patchwork', 'abc', 'x', 'a-much-longer-name-for-the-loop']
const ser = (a: number, b: number) => `${hx(a >>> 0).padStart(8, '0')}-${hx(b >>> 0).padStart(8, '0')}`

function checkVm(f: Uint8Array, sealed: boolean): string | null {
  const isSealed = f.length >= 4 && f[0] === 0x4f && f[1] === 0x56 && f[2] === 0x4d && f[3] === 0x31
  if (f.length === 0) return 'The file is empty.'
  if (sealed && !isSealed) return 'This is plain bytecode. Here I want the sealed container: it starts with the four letters OVM1.'
  if (!sealed && isSealed) return 'This is a sealed container. Here I want the plain bytecode first. Sealing is the next step.'
  for (const name of OFFVM_NAMES) {
    const [a, b] = offvmSerial(name)
    const good = offvmRun(f, name, a, b)
    if (good.startsWith('vm error')) return `With the name ${name} and its right serial ${ser(a, b)} the host says: ${good}.${sealed ? ' If the plain version worked, the fault is in seal(): check unseal(seal(code, seed)) == code.' : ''}`
    if (!good.endsWith('accepted')) return `The right serial for ${name} is ${ser(a, b)}, and your program says: ${good}. It must halt with 1.`
    for (const [x, y, what] of [
      [a ^ 1, b, 'a wrong first half'],
      [a, (b + 1) >>> 0, 'a wrong second half'],
      [b, a, 'the two halves swapped'],
      [0, 0, 'all zeros'],
    ] as [number, number, string][]) {
      const bad = offvmRun(f, name, x, y)
      if (bad.endsWith('accepted')) return `Your program accepts ${what}: name ${name}, serial ${ser(x, y)}. Both halves must be checked.`
      if (bad.startsWith('vm error')) return `With ${what} (name ${name}, serial ${ser(x, y)}) the host says: ${bad}. A wrong serial must end in a clean halt, not in a crash.`
    }
  }
  return null
}

/** mission "Build a VM": plain bytecode that implements the check */
export const checkVmProgram = (f: Uint8Array) => checkVm(f, false)
/** mission "Build a VM": the same program in a sealed container */
export const checkVmSealed = (f: Uint8Array) => checkVm(f, true)

/** antidebug64.exe, mission "Debugger detected": the serial a clean run accepts (targets/solutions/antidebug64_keygen.py) */
export function antidebugSerial(name: string): string {
  const rol = (v: number, n: number) => ((v << n) | (v >>> (32 - n))) >>> 0
  const k = 0xb11c50f7
  let h = 0x811c9dc5
  for (const ch of name) {
    const c = ch.charCodeAt(0) & 0xff
    for (let r = 0; r < 64; r++) {
      h = Math.imul((h ^ c) >>> 0, 0x01000193) >>> 0
      h = (rol(h, 13) + r) >>> 0
    }
  }
  const a = (h ^ rol(k, 9)) >>> 0
  const b = (Math.imul(a, 0x9e3779b1) ^ ((k + 0x7f4a7c15) >>> 0)) >>> 0
  return `${hx(a).padStart(8, '0')}-${hx(b).padStart(8, '0')}`
}

/** ghost64.exe, mission "No imports, no strings": CRC-32 of the upper-cased name, two formulas (targets/ghost_gen.py) */
export function ghostSerial(name: string): string {
  let crc = 0xffffffff
  for (const ch of name.toUpperCase()) {
    crc ^= ch.charCodeAt(0) & 0xff
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
  }
  crc = (crc ^ 0xffffffff) >>> 0
  const k = 0x6b10c5ed
  const a = (crc ^ k) >>> 0
  const b = (Math.imul(((crc << 11) | (crc >>> 21)) >>> 0, 0x01000193) + name.length + k) >>> 0
  return `${hx(a).padStart(8, '0')}-${hx(b).padStart(8, '0')}`
}

// ---- nano64.exe, mission "Nanomites" (targets/solutions/nano64_fix.py and nano64_keygen.py) ----
/** address of the hole, condition code, jump target */
const NANO_SITES: [number, number, number][] = [
  [0x100e, 0x4, 0x1059],
  [0x1016, 0x2, 0x1026],
  [0x101e, 0x7, 0x1026],
  [0x103b, 0x5, 0x104a],
  [0x105d, 0xc, 0x108d],
  [0x106d, 0x5, 0x108d],
  [0x1081, 0x5, 0x108d],
]

/** the uploaded nano64.exe must have its seven conditional jumps back */
export function checkNanoPatch(f: Uint8Array): string | null {
  const at = (rva: number) => rva - 0x1000 + 0x400
  const va = (rva: number) => hx(0x140000000 + rva)
  if (f.length < 0x2000 || f[0] !== 0x4d || f[1] !== 0x5a) return 'That is not a Windows program.'
  if ([0x41, 0xb9, 0x30, 0x4e, 0x41, 0x4e].some((b, i) => f[at(0x1000) + i] !== b)) return 'This is not nano64.exe: the check does not start at 140001000.'
  for (const [site, cc, target] of NANO_SITES) {
    const o = at(site)
    let gotCc: number
    let gotTarget: number
    if (f[o] === 0xcc) return `There is still a breakpoint at ${va(site)}. The child would stop there with nobody to catch it.`
    if (f[o] === 0x0f && (f[o + 1] & 0xf0) === 0x80) {
      gotCc = f[o + 1] & 0xf
      gotTarget = site + 6 + (f[o + 2] | (f[o + 3] << 8) | (f[o + 4] << 16) | (f[o + 5] << 24))
    } else if ((f[o] & 0xf0) === 0x70) {
      gotCc = f[o] & 0xf
      gotTarget = site + 2 + ((f[o + 1] << 24) >> 24)
      if ([2, 3, 4, 5].some((i) => f[o + i] !== 0x90)) return `At ${va(site)} there is a short jump, but the four bytes behind it are no longer NOPs.`
    } else return `At ${va(site)} I do not see a conditional jump. It starts with 0F 8x (or 7x for the short form).`
    if (gotCc !== cc) return `The jump at ${va(site)} has the wrong condition. Check the second dword of its table entry: the opcode is 80 plus that code.`
    if (gotTarget !== target) return `The jump at ${va(site)} has the right condition but lands at ${va(gotTarget)}. The distance counts from the end of the jump.`
  }
  return null
}

export function nanoSerial(name: string): string {
  const rol = (v: number, n: number) => ((v << n) | (v >>> (32 - n))) >>> 0
  let h = 0x4e414e30
  let n = 0
  for (const ch of name) {
    let c = ch.charCodeAt(0) & 0xff
    if (c >= 0x61 && c <= 0x7a) c -= 0x20
    h = rol(Math.imul((h ^ c) >>> 0, 0x01000193) >>> 0, 7)
    h = n & 1 ? (h ^ 0xdeadc0de) >>> 0 : (h + 0x5f3759df) >>> 0
    n++
  }
  return `${hx((h ^ 0x0ffb10c5) >>> 0).padStart(8, '0')}-${hx(~(rol(h, 13) + n) >>> 0).padStart(8, '0')}`
}

// ---- Ring 0 is watching (ringwatch.sys + ring64.exe) ----
// The check lives in the driver; targets/solutions/test_ring64.py ran this model against the loaded driver.

/** `debugged` gives the serial the driver wants while the process has a debugger on it */
export function ringSerial(name: string, debugged = false): string {
  const k = debugged ? 0xe3709fee : 0x30c0ffee
  let h = 0x52494e47
  let n = 0
  for (const ch of name) {
    h = Math.imul((h + (ch.charCodeAt(0) & 0xff)) >>> 0, 0x01000193) >>> 0
    h = (h ^ (h >>> 15)) >>> 0
    n++
  }
  const rol9 = ((h << 9) | (h >>> 23)) >>> 0
  return `${hx((h ^ k) >>> 0).padStart(8, '0')}-${hx((rol9 + Math.imul(k, n)) >>> 0).padStart(8, '0')}`
}

/** ring64.exe with the verdict test at 14000122F taken out. Only the three patches run against the driver pass. */
export function checkRingPatch(f: Uint8Array): string | null {
  if (f.length < 0x1000 || f[0] !== 0x4d || f[1] !== 0x5a) return 'That is not a Windows program.'
  if ([0x81, 0x7d, 0xf8, 0xde, 0xc0, 0x0d, 0x60].some((b, i) => f[0x628 + i] !== b))
    return 'The compare at 140001228 is gone or changed. Leave `cmp dword [rbp-8], 600DC0DE` alone and work on the jump behind it. (Or this is not ring64.exe.)'
  const a = f[0x62f]
  const b = f[0x630]
  if (a === 0x75 && b === 0x58) return 'Nothing changed: `75 58` is still at 14000122F, file offset 62F.'
  if ((a === 0x90 && b === 0x90) || (a === 0x75 && b === 0x00) || (a === 0xeb && b === 0x00)) return null
  if (a === 0x74) return 'That turns it around: now only a wrong serial registers. The jump must never be taken.'
  if (a === 0xeb) return 'An unconditional jump to the “Wrong serial.” side. It has to fall through, not jump.'
  return 'Not a patch we ran. Two bytes at file offset 62F: `90 90`, or keep the jump and give it distance 0.'
}

// ---- Code that changes itself (selfmod64.exe) ----
// targets/solutions/test_selfmod64.py proves the keygen and both accepted unsealed layouts on the real program.

export function selfmodSerial(name: string): string {
  const rol = (v: number, n: number) => (n & 31 ? ((v << (n & 31)) | (v >>> (32 - (n & 31)))) >>> 0 : v >>> 0)
  let h = 0x5afec0de
  let n = 0
  for (const ch of name) {
    h = Math.imul(rol((h ^ (ch.charCodeAt(0) & 0xff)) >>> 0, 5), 0x9e3779b1) >>> 0
    n++
  }
  const k = rol(0xc0def00d, n)
  return `${hx((h ^ k) >>> 0).padStart(8, '0')}-${hx((rol(h, 13) + k) >>> 0).padStart(8, '0')}`
}

/** the 94h bytes of .blink (140016000) in the clear */
const SELFMOD_PLAIN = 'B811111111C3662E0F1F840000000000555657534883EC28488D6C2420440FB6094584C9742E4889C8BEDEC0FE5A31C9450FB6C94131F141C1C1054169F1B179379E83C101440FB60C084584C975E183F903730431C0EB33B80DF0DEC0D3C089059CFFFFFF4489C789D3E891FFFFFFC70588FFFFFF1111111131C331F3C1C60D01C631F731C009DF0F94C04883C4285B5F5E5DC3'

/** selfmod64.exe with the check decrypted in the file and the decryption switched off */
export function checkSelfmodUnsealed(f: Uint8Array): string | null {
  const BLINK = 0x11c00
  const STUB = 0x11e00
  if (f.length < 0x12000 || f[0] !== 0x4d || f[1] !== 0x5a) return 'That is not a Windows program.'
  if ([0x55, 0x41, 0x57, 0x41, 0x56].some((b, i) => f[STUB + i] !== b)) return 'This is not selfmod64.exe: nothing I know at 140017000.'
  const sealed = [0xb8, 0xfa, 0xe6, 0xbc, 0xe5, 0x1c]
  if (sealed.every((b, i) => f[BLINK + i] === b)) return 'The section at file offset 11C00 is still encrypted. This is the file as shipped.'
  for (let i = 0; i < SELFMOD_PLAIN.length / 2; i++) {
    if (f[BLINK + i] !== parseInt(SELFMOD_PLAIN.substr(i * 2, 2), 16))
      return `Byte ${hx(i)} of the section (file offset ${hx(BLINK + i)}, address ${hx(0x140016000 + i)}) is not what the decrypted check has there. Wrong key, or a dump taken at the wrong moment.`
  }
  const nops = (o: number) => [0, 1, 2, 3, 4].every((i) => f[STUB + o + i] === 0x90)
  const call = (o: number) => f[STUB + o] === 0xe8
  if (f[STUB + 0xc0] === 0xc3) return null
  if (nops(0x4c) && nops(0x6c)) return null
  if (call(0x4c) && call(0x6c))
    return 'The code in the file is plain now, and the program still “decrypts” it at start: plain becomes garbage. Switch the decryption off: both calls to 1400170C0, or the routine itself.'
  if (nops(0x4c) !== nops(0x6c)) return 'One call to 1400170C0 is gone, the other is still there. It runs once before the check and once after: both, or neither.'
  return 'The check is decrypted, but I do not recognise how you switched the decryption off. We ran two ways: five `90` over each call (file offsets 11E4C and 11E6C), or `C3` as first byte of the routine (11EC0).'
}

// ---- Act 1, second half: the windowed targets. Each check accepts exactly the patches its proof script ran
// (targets/solutions/test_<target>.py, on a hidden desktop) plus the same thing written with other bytes.

const i32 = (f: Uint8Array, o: number) => f[o] | (f[o + 1] << 8) | (f[o + 2] << 16) | (f[o + 3] << 24)
/** does the code at `va` reach `target` through nothing but nops and plain jumps? */
function lands(f: Uint8Array, va: number, target: number): boolean {
  for (let n = 0; n < 12; n++) {
    if (va === target) return true
    const o = vaToOffset(f, va)
    if (o < 0) return false
    if (f[o] === 0x90) va += 1
    else if (f[o] === 0xeb) va += 2 + ((f[o + 1] << 24) >> 24)
    else if (f[o] === 0xe9) va += 5 + i32(f, o + 1)
    else return false
  }
  return va === target
}
const nopped = (f: Uint8Array, va: number, n: number) => {
  const o = vaToOffset(f, va)
  return o >= 0 && Array.from({ length: n }, (_, i) => f[o + i]).every((b) => b === 0x90)
}
const isPe = (f: Uint8Array) => f.length > 0x400 && f[0] === 0x4d && f[1] === 0x5a
/** registerme64.exe with both nags dead */
export function checkRegistermePatch(f: Uint8Array): string | null {
  if (!isPe(f)) return 'That is not a Windows program.'
  if (f.length !== 74240 || !eq(f, 0x5a8, [0x31, 0xc9, 0xff, 0x15])) return 'This is not registerme64.exe. Take a fresh copy from the Vault and patch that.'
  const flag = f[0x11a28] !== 0 || f[0x11a29] !== 0 || f[0x11a2a] !== 0 || f[0x11a2b] !== 0
  const start =
    flag || lands(f, 0x140001023, 0x140001041) || lands(f, 0x14000101c, 0x140001041) || lands(f, 0x140001025, 0x140001041) || nopped(f, 0x14000103b, 6)
  const close = [0x14000118c, 0x140001193, 0x14000119a, 0x14000119c].some((a) => lands(f, a, 0x1400011a8)) || nopped(f, 0x1400011a2, 6)
  if (start && close) return null
  if (!start && !close) {
    if (eq(f, 0x423, [0x75, 0x1c]) && eq(f, 0x5a2, [0xff, 0x15])) return 'Nothing changed: both nags are still in there. Did you save with Ctrl+P → Patch File, and pick the new file?'
    return 'Something changed, but both nags still show. Starting nag: the `jne` at 140001023. Closing nag: the block from 14000118C to the call at 1400011A2.'
  }
  if (!start) return 'The closing nag is dead. The starting nag still shows: look at the `jne` at 140001023, or at the variable it tests.'
  return flag
    ? 'The variable says “registered” now, so the starting nag is gone. The closing nag never asks the variable: it always shows. Jump over it or nop its call.'
    : 'The starting nag is dead. The closing nag still shows: nothing guards it, so jump over it (14000118C) or nop the call (1400011A2).'
}

/** phonebook64.exe: both limits lifted, no red text, and a title bar that does not say UNREGISTERED */
export function checkPhonebookPatch(f: Uint8Array): string | null {
  if (!isPe(f)) return 'That is not a Windows program.'
  if (f.length !== 75776 || !eq(f, vaToOffset(f, 0x1400013ee), [0xff, 0x15]))
    return 'This is not phonebook64.exe. Take a fresh copy from the Vault and patch that.'
  const flag = [0, 1, 2, 3].some((i) => f[0x12040 + i] !== 0)
  const entries = flag || lands(f, 0x1400013c3, 0x1400014db) || lands(f, 0x1400013cb, 0x1400014db)
  const groups = flag || lands(f, 0x140001480, 0x1400014a2) || lands(f, 0x140001484, 0x1400014a2)
  const red = flag || lands(f, 0x1400013fb, 0x14000143f)
  const T = 0xd60c
  const title = Array.from(f.slice(T, T + 36))
  const end = title.indexOf(0)
  const text = String.fromCharCode(...title.slice(0, end < 0 ? 36 : end))
  if (!entries && !groups && !red && text === 'PhoneBook 64 - UNREGISTERED VERSION') return 'Nothing changed. Did you save with Ctrl+P → Patch File, and pick the new file?'
  if (!entries) return 'The fifth entry is still refused. Look at the two jumps above the “limited to 4 entries” message: 1400013C3 and 1400013CB.'
  if (!groups) return 'Entries are free now. The fourth group is still refused: same pattern, at 140001480 and 140001484.'
  if (!red) return 'Both limits are gone, and the red “Please register!” line is still drawn. The jump at 1400013FB decides that.'
  if (end < 0) return 'The title has no zero byte at its end any more: you wrote past the 35 characters it has. The program now reads on into the next string. Shorter text, and zeros behind it.'
  if (/unregistered/i.test(text)) return `Everything works, and the title bar still says “${text}”. That text is at 14000F00C in the dump: overwrite it, and fill what is left with zero bytes.`
  if (!text.trim()) return 'An empty title bar looks broken. Give it a name.'
  if (/[^\x20-\x7e]/.test(text)) return 'There are bytes in the title that are not printable text. Fill the rest of the old string with `00`, not with anything else.'
  return null
}

/** trial64.exe patched at the cause: the counter that was read from trial.dat is thrown away */
export function checkTrialPatch(f: Uint8Array): string | null {
  if (!isPe(f)) return 'That is not a Windows program.'
  if (f.length !== 75264 || !eq(f, vaToOffset(f, 0x1400010db), [0x41, 0x8d, 0x7f, 0x01])) return 'This is not trial64.exe (or the line at 1400010DB is damaged). Take a fresh copy from the Vault.'
  const o = vaToOffset(f, 0x1400010d7)
  const b = [f[o], f[o + 1], f[o + 2], f[o + 3]]
  const is = (...x: number[]) => x.every((v, i) => b[i] === v)
  const zero3 = (i: number) => b[i] === 0x45 && [0x31, 0x33, 0x29, 0x2b].includes(b[i + 1]) && b[i + 2] === 0xff
  const clean = (zero3(0) && b[3] === 0x90) || (b[0] === 0x90 && zero3(1)) || is(0x41, 0x83, 0xe7, 0x00)
  if (clean) return null
  const j1 = lands(f, 0x14000114c, 0x14000117a)
  const j2 = lands(f, 0x140001330, 0x14000134e)
  if (j1 && j2) return 'That works, and it gives you away: on run 6 it says “This is run 6 of your 5 trial runs.” kestrel will not ship that. Patch the cause: the line at 1400010D7 that loads the counter.'
  if (j1 || j2) return 'One of the two jumps is patched. The other one still changes direction when the trial is over. And the clean fix is neither of them: 1400010D7.'
  if (is(0x44, 0x8b, 0x7d, 0xe0)) return 'Nothing changed at 1400010D7: it still loads the counter from the file. Did you save with Ctrl+P → Patch File?'
  return 'The four bytes at 1400010D7 are changed, but not into something we ran. `xor r15d, r15d` is three bytes (`45 31 FF`), plus one `90`.'
}

// ---- Follow the API (cleaner64.exe)
export function cleanerSerial(name: string): string {
  let h = 0x5c64
  for (const ch of name) h = (Math.imul(h, 33) + ((ch.charCodeAt(0) & 0xff) | 0x20)) >>> 0
  return 'SC-' + String(h % 1000000).padStart(6, '0')
}

/** cleaner64.exe with the routine that really decides (140001690) made to answer yes */
export function checkCleanerPatch(f: Uint8Array): string | null {
  if (!isPe(f)) return 'That is not a Windows program.'
  if (f.length < 0x2000 || !eq(f, vaToOffset(f, 0x140001517), [0xe8])) return 'This is not cleaner64.exe. Take a fresh copy from the Vault and patch that.'
  const o = vaToOffset(f, 0x140001690)
  const real = (f[o] === 0xb0 && f[o + 1] !== 0 && f[o + 2] === 0xc3) || (f[o] === 0xb8 && f[o + 1] !== 0 && f[o + 5] === 0xc3)
  if (real) return null
  const front = nopped(f, 0x1400014b7, 6) || lands(f, 0x1400014b7, 0x1400014bd)
  if (front)
    return 'You opened the front door: it will say “Registration successful”, and one box later “could not be verified”. The routine at 140001690 still says no, and the start-up and the About box ask only that one.'
  if (f[o] === 0xb0 && f[o + 1] === 0) return '`mov al, 0` is the answer “not registered”. It wants anything but zero.'
  if (f[o] === 0xc3) return 'A bare `ret` returns whatever happens to be in al. Set al first: `mov al, 1`, then `ret`.'
  if (f[o] === 0x55) return 'The routine at 140001690 is untouched. Did you save with Ctrl+P → Patch File, and pick the new file?'
  return 'The start of 140001690 is changed, but not into something we ran. Three bytes do it: `B0 01 C3`.'
}

// ---- Address arithmetic (typewriter64.exe): patched by file offset. targets/solutions/test_typewriter64.py ran each accepted patch.
export function checkTypewriterPatch(f: Uint8Array): string | null {
  if (!isPe(f)) return 'That is not a Windows program.'
  if (f.length !== 74752 || !eq(f, 0x613, [0xe8]) || !eq(f, 0x618, [0x85, 0xc0])) return 'This is not typewriter64.exe. Take a fresh copy from the Vault and patch that.'
  const a = f[0x61a]
  const b = f[0x61b]
  const always1 = f[0x680] === 0xb8 && (f[0x681] | f[0x682] | f[0x683] | f[0x684]) !== 0 && f[0x685] === 0xc3
  if ((a === 0x90 && b === 0x90) || (a === 0x74 && b === 0x00) || (a === 0xeb && b === 0x00) || always1) return null
  if (a === 0x74 && b === 0x36)
    return 'Offset 61A still holds `74 36`. If you did change bytes, you changed them somewhere else: an address from the disassembler is not a position in the file. RVA − section RVA + PointerToRawData.'
  if (a === 0x75) return '`75` turns the jump around: now the real serial is refused and everything else is accepted. Funny, and not a release.'
  if (a === 0xeb) return 'An unconditional jump to “Wrong serial!”. It has to fall through into the good message, not jump.'
  return 'The two bytes at offset 61A are changed, but not into something we ran. `90 90` does it.'
}

// ---- Not native (crackme64net.exe): the nag's IL must be gone from Main. targets/solutions/test_crackme64net.py
export function netSerial(name: string): string {
  let v = 0
  for (const c of name.toUpperCase()) v += c.charCodeAt(0) * 3
  return String((v % 90000) + 10000)
}
const utf16 = (s: string) => [...s].flatMap((c) => [c.charCodeAt(0) & 255, c.charCodeAt(0) >> 8])
const find = (f: Uint8Array, pat: number[], from = 0, to = f.length) => {
  outer: for (let i = from; i + pat.length <= to; i++) {
    for (let j = 0; j < pat.length; j++) if (f[i + j] !== pat[j]) continue outer
    return i
  }
  return -1
}
/** file offset and size of a .NET metadata heap (such as #US, the user strings), or null */
export function netHeap(f: Uint8Array, name: string): [number, number] | null {
  const root = find(f, [0x42, 0x53, 0x4a, 0x42]) // "BSJB"
  if (root < 0) return null
  const dv = new DataView(f.buffer, f.byteOffset, f.byteLength)
  let p = root + 16 + dv.getUint32(root + 12, true)
  const n = dv.getUint16(p + 2, true)
  p += 4
  for (let i = 0; i < n && p + 8 < f.length; i++) {
    const off = dv.getUint32(p, true)
    const size = dv.getUint32(p + 4, true)
    let e = p + 8
    let s = ''
    while (f[e]) s += String.fromCharCode(f[e++])
    if (s === name) return [root + off, size]
    p = (e + 4) & ~3
  }
  return null
}
export function checkNetNag(f: Uint8Array): string | null {
  if (!isPe(f)) return 'That is not a Windows program.'
  const us = netHeap(f, '#US')
  if (!us || find(f, utf16('Task 1 solved!')) < 0) return 'This is not crackme64net.exe (or not a .NET program at all). Open the real one in dnSpyEx, edit, and save the module.'
  const loads = (text: string) => {
    const at = find(f, utf16(text), us[0], us[0] + us[1])
    if (at < 0) return false
    const tok = (at - 1 - us[0]) | 0x70000000
    return find(f, [0x72, tok & 255, (tok >> 8) & 255, (tok >> 16) & 255, 0x70]) >= 0
  }
  if (loads('Task 3: remove this nag screen!'))
    return find(f, utf16('Debugger detected! Bye.'), us[0], us[0] + us[1]) >= 0 && f.length === 6144 && eq(f, 0x68c, [0x72, 0x2d, 0x02, 0x00, 0x70, 0x72])
      ? 'The nag is still in `Main`: `ldstr "Task 3: remove this nag screen!"` and the three instructions behind it. Did you use **File → Save Module** and upload the saved file?'
      : 'Something still loads the text “Task 3: remove this nag screen!” (an `ldstr` with its token). The nag is not gone.'
  // an edited text or a half-removed call still loads the box's caption
  if (loads('CrackMe64.NET - nag'))
    return '`Main` still loads the nag’s caption, so the box still shows (or the method is broken). Changing the words is not enough: the two `ldstr`, the `call` and the `pop` all go.'
  if (f.length === 6144 && f[0x69b] === 0x26 && [0x68c, 0x691, 0x696].every((o) => f[o] === 0))
    return 'You removed the two `ldstr` and the `call`, and left the `pop`. It now pops a value nobody pushed, and the runtime refuses the whole method: “invalid program”. The `pop` goes too.'
  return null
}

// ---- One patch is not enough (planner64.exe). targets/solutions/test_planner64.py
export function plannerSerial(name: string): string {
  let v = 0
  for (const c of name) v = (Math.imul(v, 7) + (c.charCodeAt(0) & 0xff)) >>> 0
  const d4 = (n: number) => String(n).padStart(4, '0')
  return `TP64-${d4(v % 10000)}-${d4(Math.floor(v / 10000) % 10000)}`
}
export function checkPlannerPatch(f: Uint8Array): string | null {
  if (!isPe(f)) return 'That is not a Windows program.'
  if (!eq(f, vaToOffset(f, 0x1400014c0), [0xff, 0x14, 0xc2]) || !eq(f, vaToOffset(f, 0x14000f0a8), [0x10, 0x16, 0x00, 0x40, 0x01]))
    return 'This is not planner64.exe (or the call through the table at 1400014C0 is damaged). Take a fresh copy from the Vault.'
  const OBST: [number, string][] = [
    [0x14000142f, 'the length check'],
    [0x140001439, 'the first dash'],
    [0x140001443, 'the second dash'],
  ]
  const open = OBST.map(([a]) => nopped(f, a, 6) || lands(f, a, a + 6))
  const o = vaToOffset(f, 0x1400014ae)
  let cl: number | null = null
  let i = 0
  while (i < 5) {
    if (f[o + i] === 0x90) i++
    else if (f[o + i] === 0xb1 && i < 4) {
      cl = f[o + i + 1]
      i += 2
    } else break
  }
  const code = i === 5 ? cl : null
  const table = eq(f, vaToOffset(f, 0x14000f0a0), [0x10, 0x16, 0x00, 0x40, 0x01, 0x00, 0x00, 0x00])
  const untouched = eq(f, o, [0x40, 0x20, 0xf9, 0x20, 0xc1])
  if (open.every((x) => !x) && untouched && !table) return 'Nothing changed. Did you save with Ctrl+P → Patch File, and pick the new file?'
  const shut = OBST.filter((_, k) => !open[k])
  if (shut.length) return `With the serial \`12345\` this still ends in “Error 0x1F”: ${shut.map(([a, what]) => `${what} at ${hx(a)}`).join(', ')} still jump${shut.length === 1 ? 's' : ''} away.`
  if (code === 1 || table) return null
  if (code !== null && code !== 0) return `\`mov cl, ${hx(code)}\` makes the index ${hx(code)}. The table has two entries, 0 and 1. Entry ${hx(code)} is whatever bytes come after it, and the program calls that.`
  if (code === 0) return 'Index 0 is the badboy: “The serial you entered is not valid.” You want entry 1.'
  if (untouched) return 'The three jumps are open, so the error is gone. The answer is still worked out honestly in `cl`: a wrong serial gets “not valid”. Force `cl` to 1 at 1400014AE.'
  return 'The five bytes at 1400014AE are changed, but not into something we ran. `mov cl, 1` and three nops: `B1 01 90 90 90`.'
}

// ---- Code cave (menustudio64.exe). targets/solutions/test_menustudio64.py
export function checkMenustudioPatch(f: Uint8Array): string | null {
  if (!isPe(f)) return 'That is not a Windows program.'
  const END = 0x140001998
  if (!eq(f, vaToOffset(f, END), [0x5e, 0x5d, 0xc3]) || !eq(f, vaToOffset(f, 0x1400018d0), [0x55]))
    return 'This is not menustudio64.exe (or the end of the check at 140001998 is damaged). Take a fresh copy from the Vault.'
  const ORIG = [0x31, 0xc0, 0x83, 0xfa, 0x3c, 0x0f, 0x94, 0xc0, 0x44, 0x01, 0xc0, 0x48, 0x83, 0xc4, 0x28]
  const same = eq(f, vaToOffset(f, 0x140001989), ORIG)
  if (same)
    return f[0x12400]
      ? 'That is the one-byte way (the flag at 140015000), and it works: no nag. Keep it in mind. This step wants the other attack: the check at 1400018D0 must return 4, through a cave.'
      : 'Nothing changed. Did you save with Ctrl+P → Patch File, and pick the new file?'
  let va = 0x140001989
  let eax: number | null = null
  let rsp = 0
  let jumped = false
  for (let n = 0; n < 60 && va !== END; n++) {
    if (jumped && va > 0x140001991 && va < END) return `Your cave jumps back to ${hx(va)}. That is in the middle of the bytes your own \`jmp\` overwrote. The first whole instruction after them is at 140001998.`
    const o = vaToOffset(f, va)
    if (o < 0) return `The jump goes to ${hx(va)}, and that address is not in the file. A cave has to be inside the bytes the file really has: for .text, below 14000E600.`
    const b = f[o]
    if (b === 0x90) va += 1
    else if (b === 0xcc) return `The program runs into \`CC\` at ${hx(va)}: empty cave bytes. Is your code at the address your jump goes to, and does it end with a jump back?`
    else if (eq(f, o, [0x31, 0xc0]) || eq(f, o, [0x33, 0xc0])) [eax, va] = [0, va + 2]
    else if (eq(f, o, [0x83, 0xfa])) va += 3
    else if (eq(f, o, [0x0f, 0x94, 0xc0]) || eq(f, o, [0x44, 0x01, 0xc0])) [eax, va] = [null, va + 3]
    else if (b === 0xb8) [eax, va] = [i32(f, o + 1) >>> 0, va + 5]
    else if (eq(f, o, [0x6a, 0x04, 0x58])) [eax, va] = [4, va + 3]
    else if (eq(f, o, [0x48, 0x83, 0xc4, 0x28])) [rsp, va] = [rsp + 0x28, va + 4]
    else if (b === 0xeb) [jumped, va] = [true, va + 2 + ((f[o + 1] << 24) >> 24)]
    else if (b === 0xe9) [jumped, va] = [true, va + 5 + i32(f, o + 1)]
    else return `At ${hx(va)} there is an instruction I do not follow (first byte ${hx(b).padStart(2, '0')}). The cave needs three: \`mov eax, 4\`, \`add rsp, 28\`, and the \`jmp\` back.`
  }
  if (va !== END) return 'Your patch sends the program in circles.'
  if (rsp === 0) return 'The check returns, but `add rsp, 28` never ran: your jump overwrote it and the cave does not do it again. The `pop`s then take the wrong values and the `ret` goes nowhere. It crashes.'
  if (rsp !== 0x28) return '`add rsp, 28` runs more than once on the way out. Once: either in the cave or in the original place, not both.'
  if (eax === null) return 'The stack is fine, but eax is still whatever the checks added up. Nothing on the way sets it to 4.'
  if (eax !== 4) return `The check now always returns ${hx(eax)}. Both callers compare with 4.`
  return null
}

// ---- Act 2: the unpacking chain (s03 to s06). What Scylla really writes for each case is kept in tests/fixtures/unpack,
// made by targets/solutions/test_unpack.py in the lab VM.
const u32 = (f: Uint8Array, o: number) => i32(f, o) >>> 0
const peAt = (f: Uint8Array) => u32(f, 0x3c)
const entryVa = (f: Uint8Array) => 0x140000000 + u32(f, peAt(f) + 40)
const dataDir = (f: Uint8Array, n: number): [number, number] => [u32(f, peAt(f) + 24 + 112 + 8 * n), u32(f, peAt(f) + 24 + 112 + 8 * n + 4)]
const offOrNull = (f: Uint8Array, va: number) => {
  try {
    return vaToOffset(f, va)
  } catch {
    return null
  }
}
const cstr = (f: Uint8Array, o: number) => {
  let s = ''
  for (let i = o; i < f.length && f[i] && s.length < 128; i++) s += String.fromCharCode(f[i])
  return s
}

/** the import directory of a PE32+ file: each DLL with the names it imports. null when the header has none or it is broken. */
export function peImports(f: Uint8Array): { dll: string; names: string[] }[] | null {
  const [rva] = dataDir(f, 1)
  if (!rva) return null
  const out: { dll: string; names: string[] }[] = []
  let d = offOrNull(f, 0x140000000 + rva)
  for (; d !== null && out.length < 64; d += 20) {
    const oft = u32(f, d)
    const name = u32(f, d + 12)
    const ft = u32(f, d + 16)
    if (!name) return out
    const n = offOrNull(f, 0x140000000 + name)
    let t = offOrNull(f, 0x140000000 + (oft || ft))
    if (n === null || t === null) return null
    const names: string[] = []
    for (; names.length < 512 && (u32(f, t) || u32(f, t + 4)); t += 8) {
      if (u32(f, t + 4) & 0x80000000) names.push('#' + (u32(f, t) & 0xffff))
      else {
        const h = offOrNull(f, 0x140000000 + u32(f, t))
        names.push(h === null ? '?' : cstr(f, h + 2))
      }
    }
    out.push({ dll: cstr(f, n), names })
  }
  return null
}

const lenaFlags = (f: Uint8Array) => {
  const at = find(f, [...'LENACFG!'].map((c) => c.charCodeAt(0)))
  return at < 0 ? -1 : u32(f, at + 12)
}
const OEP_HEAD = [0x55, 0x48, 0x89, 0xe5, 0x48, 0x8b, 0x05]

function importsVerdict(f: Uint8Array, want: number): string | null {
  const imp = peImports(f)
  if (!imp || !imp.length)
    return 'The code is unpacked, and the header has no import directory. Windows fills in no API address, and the first call through the table jumps to nowhere. That is **Dump** without **Fix Dump**.'
  const unknown = imp.filter((d) => d.dll === '?' || d.dll === '')
  const names = imp.filter((d) => d.dll !== '?').flatMap((d) => d.names)
  if (unknown.length)
    return `The import directory names a DLL called \`?\` (${unknown.reduce((a, d) => a + d.names.length, 0)} entries Scylla could not resolve). Windows cannot load a DLL called \`?\`, so this file does not start. Either the IAT range is too wide or some slots do not point into a DLL.`
  if (names.length < want) return `The import directory has ${names.length} functions. The program calls ${want}. The IAT range you gave Scylla is too small.`
  return null
}

export function checkUnpackDump(f: Uint8Array): string | null {
  if (!isPe(f)) return 'This is not unpackme64.exe.'
  const lena = offOrNull(f, 0x140018000)
  const oep = offOrNull(f, 0x1400011a0)
  if (lena === null || oep === null || !eq(f, lena, [0x9c, 0x50, 0x51, 0x56])) return 'This is not unpackme64.exe (or you cut the `.lena` section off: leave it in for this mission).'
  const plain = eq(f, oep, [0x55, 0x48, 0x89, 0xe5])
  const ep = entryVa(f)
  if (ep === 0x140018000 && !plain) return 'This is the packed file as it came: entry point 140018000, and `.text` is still noise. Dump it from memory at the OEP.'
  if (!plain) return `The entry point is ${hx(ep)}, and the code at 1400011A0 is still encrypted in this file. You changed the header without dumping the unpacked memory.`
  if (ep === 0x140018000)
    return 'The code in this file is decrypted, and the entry point is still the stub at 140018000. The stub would run again and “decrypt” good code into noise. Set the OEP in Scylla to 1400011A0 before you dump.'
  if (ep !== 0x1400011a0) return `The entry point is ${hx(ep)}. The OEP is where the stub's last \`jmp\` goes: 1400011A0.`
  return importsVerdict(f, 48)
}

function protectDump(f: Uint8Array, flag: number, file: string): string | null {
  if (!isPe(f)) return `This is not ${file}.`
  const fl = lenaFlags(f)
  if (fl < 0 || offOrNull(f, 0x140001240) === null) return `This is not ${file}.`
  if ((fl & 0x0c) !== flag) return `This is not ${file}: it is one of its sisters. Each mission wants its own target.`
  return null
}

export function checkImportDump(f: Uint8Array): string | null {
  const wrong = protectDump(f, 0, 'importme64.exe')
  if (wrong) return wrong
  const oep = vaToOffset(f, 0x140001240)
  const ep = entryVa(f)
  if (!eq(f, oep, OEP_HEAD)) return ep === 0x140018000 ? 'This is the protected file as it came. Dump it from memory at the OEP.' : `The entry point is ${hx(ep)}, and the code at 140001240 is still encrypted in this file.`
  if (ep !== 0x140001240) return `The entry point is ${hx(ep)}. The OEP is where \`jmp rcx\` goes: 140001240.`
  return importsVerdict(f, 52)
}

export function checkRedirectDump(f: Uint8Array): string | null {
  const wrong = protectDump(f, 4, 'redirectme64.exe')
  if (wrong) return wrong
  const oep = vaToOffset(f, 0x140001240)
  const ep = entryVa(f)
  const magic = vaToOffset(f, 0x14001857e)
  if (!eq(f, oep, OEP_HEAD)) {
    if (f[magic] === 0xeb || f[vaToOffset(f, 0x140018589)] === 0xeb) return 'The magic jump is patched in this file, and the file is still packed. Good first half. Now run it to the OEP and dump it: with the jump patched, every slot is a real address.'
    return ep === 0x140018000 ? 'This is the protected file as it came. Kill the redirection, then dump at the OEP.' : `The entry point is ${hx(ep)}, and the code at 140001240 is still encrypted in this file.`
  }
  if (ep !== 0x140001240) return `The entry point is ${hx(ep)}. The OEP is 140001240.`
  const v = importsVerdict(f, 52)
  if (v && v.includes('`?`')) return v + ' Here that is the redirection: 26 slots point into memory the stub allocated, not into a DLL. Patch the magic jump at 14001857E **before** the stub fills the table, then dump again.'
  return v
}

export function checkStolenDump(f: Uint8Array): string | null {
  const wrong = protectDump(f, 8, 'stolenme64.exe')
  if (wrong) return wrong
  const oep = vaToOffset(f, 0x140001240)
  const ep = entryVa(f)
  if (!eq(f, vaToOffset(f, 0x14000124b), [0xc7, 0x00, 0x01, 0x00, 0x00, 0x00, 0x5d])) return ep === 0x140018000 ? 'This is the protected file as it came. Dump it from memory.' : `The code at 14000124B is still encrypted in this file.`
  if (ep === 0x14000124b) return 'The entry point is 14000124B: behind the gap. The program starts at `mov dword [rax], 1` and nothing has set `rax`, so it dies on its first instruction. The three stolen instructions have to run first.'
  if (ep === 0x140019310) return 'The entry point is 140019310, inside the protector’s section. This dump runs (we tried it), and it needs `.lena` for ever. The job is a clean one: put the instructions back at 140001240 and make that the entry point.'
  if (ep !== 0x140001240) return `The entry point is ${hx(ep)}. Make it 140001240, where the program’s first instruction belongs.`
  if (eq(f, oep, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])) return 'The entry point is right, and the eleven bytes at 140001240 are still zero. Assemble the three stolen instructions there before you dump.'
  if (!eq(f, oep, [0x55, 0x48, 0x89, 0xe5])) return 'The first two instructions at 140001240 must be `push rbp` and `mov rbp, rsp` (`55 48 89 E5`).'
  if (!eq(f, oep + 4, [0x48, 0x8b, 0x05])) return 'The third instruction at 140001244 must be `mov rax, [14000E080]` (`48 8B 05` and a distance).'
  const target = 0x14000124b + i32(f, oep + 7)
  if (target !== 0x14000e080)
    return `Your \`mov rax, [...]\` at 140001244 reads from ${hx(target)}, not from 14000E080. ${i32(f, oep + 7) === i32(f, vaToOffset(f, 0x140019317)) ? 'You copied the bytes from `.lena` as they were. ' : ''}The four bytes after \`48 8B 05\` are a distance from the **next instruction**, so they change when the instruction moves: 14000E080 − 14000124B = CE35.`
  return importsVerdict(f, 52)
}

// ---- s07 Patch it while it runs (regclean64.exe). Proof: targets/solutions/test_regclean64.py.
export function regcleanSerial(name: string): string {
  let x = 0x1505
  for (const c of new TextEncoder().encode(name)) x = (Math.imul(x, 31) ^ c) >>> 0
  return `RC-${String(x % 100000).padStart(5, '0')}-${String.fromCharCode(65 + (x % 26))}`
}

// the unpacked code as it sits in memory, read from the running program
const RC_JE = 0x1400013f5
const RC_CHECK = 0x140001490
const RC_PLAIN: [number, number[]][] = [
  [0x1400013e1, [0x48, 0x89, 0xf1, 0x48, 0x89, 0xfa, 0xe8, 0xa4, 0x00, 0x00, 0x00, 0x48, 0x8b, 0x0d, 0x35, 0x3c, 0x01, 0x00, 0x85, 0xc0, 0x74, 0x64, 0x48, 0x8d, 0x15, 0x8d, 0xdc, 0x00, 0x00, 0x4c, 0x8d, 0x05]],
  [RC_CHECK, [0x55, 0x56, 0x57, 0x48, 0x83, 0xec, 0x40, 0x48]],
]
const hexList = (b: number[]) => b.map((x) => x.toString(16).toUpperCase().padStart(2, '0')).join(' ')
const returnsNonZero = (b: number[]) =>
  (b[0] === 0xb8 && b[5] === 0xc3 && (b[1] | b[2] | b[3] | b[4]) !== 0) ||
  (b[0] === 0xb0 && b[1] !== 0 && b[2] === 0xc3) ||
  ((b[0] === 0x31 || b[0] === 0x33) && b[1] === 0xc0 && b[2] === 0xff && b[3] === 0xc0 && b[4] === 0xc3) ||
  (b[0] === 0x6a && b[1] !== 0 && b[1] < 0x80 && b[2] === 0x58 && b[3] === 0xc3)

/** what the code does after a set of memory patches: null when any serial is accepted */
function regcleanVerdict(mem: (va: number) => number | undefined): string | null {
  const at = (va: number, n: number) => Array.from({ length: n }, (_, i) => mem(va + i) ?? -1)
  if (returnsNonZero(at(RC_CHECK, 6))) return null
  const j = at(RC_JE, 2)
  if ((j[0] === 0x90 && j[1] === 0x90) || ((j[0] === 0x74 || j[0] === 0xeb) && j[1] === 0x00)) return null
  if (j[0] === 0x75 && j[1] === 0x64) return 'With `75` the jump is turned around: junk is accepted and the real serial gets “Invalid registration code.” Take the jump out instead.'
  if (j[0] === 0xeb && j[1] === 0x64) return '`EB 64` always jumps to “Invalid registration code.” You want it to never jump.'
  if (j[0] === 0x74 && j[1] === 0x64) return 'unchanged'
  return 'unknown'
}

function checkLoaderIni(text: string): string | null {
  const kv = new Map<string, string>()
  let section = ''
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith(';') || line.startsWith('#')) continue
    const s = line.match(/^\[(.+)\]$/)
    if (s) section = s[1].toLowerCase()
    else if (section === 'loader' && line.includes('=')) kv.set(line.slice(0, line.indexOf('=')).trim().toLowerCase(), line.slice(line.indexOf('=') + 1).trim())
  }
  if (!kv.size) return 'I see no `[Loader]` section with settings in it. The file starts with a line `[Loader]`, then `Target=`, `Address1=`, `Expect1=`, `Patch1=`.'
  if ((kv.get('target') ?? '').toLowerCase() !== 'regclean64.exe') return '`Target=` must name the program to start: `regclean64.exe`.'
  if (kv.has('search1')) return 'A `Search1=` pattern is for code that moves around. This check sits at a fixed address: use `Address1`, `Expect1` and `Patch1`.'
  const bytes = (s: string) => (s.match(/[0-9a-fA-F]{1,2}/g) ?? []).map((h) => parseInt(h, 16))
  const mem = new Map<number, number>()
  for (const [va, b] of RC_PLAIN) b.forEach((x, i) => mem.set(va + i, x))
  let n = 0
  for (let i = 1; i <= 9 && kv.has(`address${i}`); i++, n++) {
    const a = kv.get(`address${i}`)!
    if (!/^(0x)?[0-9a-fA-F]+$/.test(a)) return `\`Address${i}=${a}\` is not a hex number.`
    const va = parseInt(a.replace(/^0x/i, ''), 16)
    const expect = bytes(kv.get(`expect${i}`) ?? '')
    const patch = bytes(kv.get(`patch${i}`) ?? '')
    if (!patch.length) return `\`Patch${i}=\` is missing or empty.`
    if (expect.length !== patch.length) return `\`Expect${i}\` has ${expect.length} bytes and \`Patch${i}\` has ${patch.length}. The loader refuses that: “Expect and Patch must have the same number of bytes.”`
    if (va < 0x140001000 || va >= 0x14000e000) return `Address ${hx(va)} is not in the program’s code. The check is around 1400013F5.`
    if (patch.some((_, k) => !mem.has(va + k))) return `I only know the code right around the check (1400013E1 to 140001400) and the first 8 bytes of the routine at 140001490. ${hx(va)} with ${patch.length} bytes is outside that.`
    const real = patch.map((_, k) => mem.get(va + k)!)
    if (expect.some((x, k) => x !== real[k])) {
      const file = va === RC_JE && expect[0] === 0xd8 && expect[1] === 0xdf
      return file
        ? '`D8 DF` are the bytes in the **file**: still encrypted. The loader would see them the moment the program starts and patch too early, and then the stub runs its XOR over your patch. Expect what is in memory after unpacking: `74 64`.'
        : `\`Expect${i}=${hexList(expect)}\` is not what sits at ${hx(va)} once the program is unpacked (that is \`${hexList(real)}\`). The loader would look for five seconds and give up: “The expected bytes never appeared”.`
    }
    patch.forEach((x, k) => mem.set(va + k, x))
  }
  if (!n) return 'There is no `Address1=` in the file.'
  if (kv.has('hold')) {
    if (parseInt(kv.get('hold')!.replace(/^0x/i, ''), 16) !== 0x140019622 || hexList(bytes(kv.get('holdbytes') ?? '')) !== '48 FF E1')
      return '`Hold` must be an instruction in the stub with its real bytes. The jump to the OEP is `Hold=140019622`, `HoldBytes=48 FF E1`.'
  }
  const v = regcleanVerdict((va) => mem.get(va))
  if (v === 'unchanged') return 'Your patches do not touch the `je` at 1400013F5 or the check at 140001490. A junk serial still gets “Invalid registration code.”'
  if (v === 'unknown') return 'I do not follow what this patch does. The simple ones: `90 90` over the `je` at 1400013F5, or make the routine at 140001490 return 1.'
  return v
}

export function checkRegcleanLoader(f: Uint8Array): string | null {
  if (!isPe(f)) {
    if (f.length > 4096 || f.some((b) => b === 0)) return 'Upload your `loader.ini` (a small text file) or a patched `regclean64.exe`.'
    return checkLoaderIni(new TextDecoder().decode(f))
  }
  const cfg = find(f, [...'LENACFG!'].map((c) => c.charCodeAt(0)))
  if (cfg < 0 || u32(f, cfg + 8) !== 0x1560 || offOrNull(f, RC_JE) === null) return 'This is not regclean64.exe.'
  const key = f[cfg + 24]
  const step = f[cfg + 25]
  const start = 0x140000000 + u32(f, cfg + 16)
  const plain = (va: number) => f[vaToOffset(f, va)] ^ ((key + step * (va - start)) & 0xff)
  if (f[vaToOffset(f, RC_JE)] === 0x90 && f[vaToOffset(f, RC_JE) + 1] === 0x90)
    return 'You wrote `90 90` into the file. The stub XORs those two bytes with its key (`AC`, `BB`) and memory ends up with `3C 2B`, which happens to be a harmless `cmp al, 2B`. So the jump is gone and it even works: by luck. Write `EB 00` the same way and memory gets `47 BB`, and the Register button does nothing at all. Do it on purpose: write the bytes that **decrypt to** your patch, `3C 2B`.'
  const v = regcleanVerdict(plain)
  if (v === 'unchanged') return 'This is the packed file as it came. A loader needs no changed file at all: upload your `loader.ini`. Or patch the file with bytes that decrypt to your patch.'
  if (v === 'unknown') return `After the stub’s XOR, memory at 1400013F5 holds \`${hexList([plain(RC_JE), plain(RC_JE + 1)])}\`. That is not a patch I follow. Each file byte must be your byte XOR the key byte for that address (\`AC\` and \`BB\` here).`
  return v
}

// ---- s08 Phone home (rankspy64.exe). Proof: targets/solutions/test_rankspy64.py.
function loaderIni(text: string): Map<string, string> {
  const kv = new Map<string, string>()
  let section = ''
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith(';') || line.startsWith('#')) continue
    const s = line.match(/^\[(.+)\]$/)
    if (s) section = s[1].toLowerCase()
    else if (section === 'loader' && line.includes('=')) kv.set(line.slice(0, line.indexOf('=')).trim().toLowerCase(), line.slice(line.indexOf('=') + 1).trim())
  }
  return kv
}
const iniBytes = (s: string | undefined) => ((s ?? '').match(/[0-9a-fA-F]{1,2}/g) ?? []).map((h) => parseInt(h, 16))
const iniAddr = (s: string | undefined) => parseInt((s ?? '').replace(/^0x/i, ''), 16)
const RS_KILL = 0x1400012c6
const killed = (a: number, b: number) => (a === 0x90 && b === 0x90) || ((a === 0x75 || a === 0xeb) && b === 0x00)

export function checkRankspyKill(f: Uint8Array): string | null {
  if (!isPe(f)) {
    if (f.length > 4096 || f.some((b) => b === 0)) return 'Upload a patched `rankspy64.exe` (unpacked or still packed) or a `loader.ini`.'
    const kv = loaderIni(new TextDecoder().decode(f))
    if ((kv.get('target') ?? '').toLowerCase() !== 'rankspy64.exe') return '`Target=` must be `rankspy64.exe`, in a `[Loader]` section.'
    let hit = false
    for (let i = 1; i <= 9 && kv.has(`address${i}`); i++) {
      if (iniAddr(kv.get(`address${i}`)) !== RS_KILL) continue
      const e = iniBytes(kv.get(`expect${i}`))
      const p = iniBytes(kv.get(`patch${i}`))
      if (e.length !== p.length) return 'The loader refuses this: “Expect and Patch must have the same number of bytes.”'
      if (e[0] !== 0x75 || e[1] !== 0x0c) return 'The bytes at 1400012C6 after unpacking are `75 0C`. With another `Expect` the loader waits five seconds and gives up.'
      if (!killed(p[0], p[1])) return 'The patch at 1400012C6 must take the `jne` out: `90 90`.'
      hit = true
    }
    if (!hit) return 'The kill is one patch at 1400012C6 (`75 0C` → `90 90`). Your ini does not patch that address.'
    if (!kv.has('hold'))
      return 'Right patch, and it arrives too late. This check runs at start-up, a moment after the stub hands over. We started this loader five times: five times “Not licensed”, with the patch sitting in memory behind a check that had already run. Hold the target at the stub’s last jump: `Hold=140019622`, `HoldBytes=48 FF E1`.'
    if (iniAddr(kv.get('hold')) !== 0x140019622 || iniBytes(kv.get('holdbytes')).join() !== [0x48, 0xff, 0xe1].join()) return 'The stub’s jump to the OEP is at 140019622, bytes `48 FF E1`. Use those for `Hold` and `HoldBytes`.'
    return null
  }
  const cfg = find(f, [...'LENACFG!'].map((c) => c.charCodeAt(0)))
  if (cfg < 0 || u32(f, cfg + 8) !== 0x16b0 || offOrNull(f, RS_KILL) === null) return 'This is not rankspy64.exe.'
  const ep = entryVa(f)
  const packed = ep === 0x140019000
  const key = f[cfg + 24]
  const step = f[cfg + 25]
  const start = 0x140000000 + u32(f, cfg + 16)
  const at = (va: number, n: number) => Array.from({ length: n }, (_, i) => (packed ? f[vaToOffset(f, va + i)] ^ ((key + step * (va + i - start)) & 0xff) : f[vaToOffset(f, va + i)]))
  if (!packed) {
    if (ep !== 0x1400016b0) return `The entry point is ${hx(ep)}. The OEP of this one is 1400016B0.`
    if (!eq(f, vaToOffset(f, 0x1400016b0), [0x55, 0x48, 0x89, 0xe5])) return 'The entry point says “unpacked”, and the code at 1400016B0 is still encrypted in this file.'
    const v = importsVerdict(f, 66)
    if (v) return v
  } else if (f[vaToOffset(f, RS_KILL)] === 0x90 && f[vaToOffset(f, RS_KILL) + 1] === 0x90) {
    return `You wrote \`90 90\` into the packed file. The stub XORs it and memory gets \`${hexList(at(RS_KILL, 2))}\`. Write the bytes that decrypt to \`90 90\`: each one is 90 XOR the key byte for its address, and the key byte is file byte XOR memory byte.`
  }
  const k = at(RS_KILL, 2)
  if (killed(k[0], k[1])) return null
  const b1 = at(0x1400013ae, 6)
  const b2 = at(0x140001408, 6)
  const jmp1 = b1[0] === 0xe9 || (b1[0] === 0x90 && b1[1] === 0xe9)
  const jmp2 = b2[0] === 0xe9 || (b2[0] === 0x90 && b2[1] === 0xe9)
  if (jmp1 && jmp2) return 'That is the bypass, both halves: it works, and the program still calls the server every time somebody clicks Verify (our listener saw the request). The job is the kill. Find the place where the program decides whether it needs to ask at all.'
  if (jmp1) return 'The first half of the bypass: the title says Licensed, and Check rankings answers “Your licence could not be confirmed.” There is a second check at 1400013F8. Better: skip the bypass and kill the check at start-up.'
  if (returnsNonZero(at(0x140001550, 6))) return 'You made the server routine return without asking. Verify now says Licensed, and Check rankings says “Your licence could not be confirmed.”: the routine also sets a flag at 1400150B4 when the server says OK, and your shortcut skips that. Go for the start-up check instead.'
  if (k[0] === 0x75 && k[1] === 0x0c) return packed ? 'This is the protected file as it came (or your patch is somewhere I do not look). The kill is at 1400012C6.' : 'Unpacked, and not patched yet. The kill is at 1400012C6.'
  return `At 1400012C6 your file has \`${hexList(k)}\`${packed ? ' once the stub has decrypted it' : ''}. I do not follow that. \`90 90\` there is the whole job.`
}

// ---- s09 It checks itself (spyguard64.exe). Proof: targets/solutions/test_spyguard64.py.
const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()
export function crc32(f: Uint8Array, zeroFrom = -1): number {
  let c = 0xffffffff
  for (let i = 0; i < f.length; i++) c = CRC_TABLE[(c ^ (zeroFrom >= 0 && i >= zeroFrom && i < zeroFrom + 4 ? 0 : f[i])) & 255] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
const SG = { days1: 0x140001049, days2: 0x140001079, nag: 0x14000118f, loud: 0x1400014cc, silent: 0x1400016f7 }
const SG_ORIG: [number, number[]][] = [
  [SG.days1, [0xde, 0xe1]],
  [SG.days2, [0xde, 0xe1]],
  [SG.nag, [0x75, 0x2f]],
  [SG.loud, [0x75, 0x1f]],
  [SG.silent, [0x75, 0x62]],
]
const sgDays = (a: number[]) => (a[0] === 0xdd && a[1] === 0xd9 ? 'fstp' : a[0] === 0xde && a[1] === 0xc1 ? 'faddp' : a[0] === 0xde && a[1] === 0xe1 ? 'orig' : 'other')

function spyguardCode(at: (va: number) => number[]): string | null {
  const d1 = sgDays(at(SG.days1))
  const d2 = sgDays(at(SG.days2))
  if (d1 === 'orig' && d2 === 'orig') return 'The trial still counts down: `fsubrp` at 140001049 and at 140001079 are untouched. After 14 days it says “expired” and quits.'
  if (d1 === 'other' || d2 === 'other') return 'I do not follow your change to the days routine. The two-byte swaps we ran: `DD D9` (`fstp st1`, always 14) or `DE C1` (`faddp`, 14 plus the days used).'
  if (d1 !== d2)
    return `The days are computed twice, at 140001049 and at 140001079, and the About box compares the two answers. Yours differ (${d1 === 'orig' ? 'the first' : d2 === 'orig' ? 'the second' : 'each'} routine ${d1 === 'orig' || d2 === 'orig' ? 'is untouched' : 'got a different patch'}): Help → About ends in “Error 0x2A: SpyGuard 64 is damaged.”`
  const nag = at(SG.nag)
  if (nag[0] === 0x75) return 'The days are fixed. The nag still comes up at every start: the `jne` at 14000118F never jumps. Make it a `jmp`.'
  if (!(nag[0] === 0xeb && nag[1] === 0x2f)) return 'At 14000118F the jump over the nag must always be taken: `EB 2F`.'
  return null
}

export function checkSpyguard(f: Uint8Array): string | null {
  if (!isPe(f)) {
    if (f.length > 4096 || f.some((b) => b === 0)) return 'Upload a patched `spyguard64.exe` or a `loader.ini`.'
    const kv = loaderIni(new TextDecoder().decode(f))
    if ((kv.get('target') ?? '').toLowerCase() !== 'spyguard64.exe') return '`Target=` must be `spyguard64.exe`, in a `[Loader]` section.'
    const mem = new Map<number, number>()
    for (const [va, b] of SG_ORIG) b.forEach((x, i) => mem.set(va + i, x))
    for (let i = 1; i <= 9 && kv.has(`address${i}`); i++) {
      const va = iniAddr(kv.get(`address${i}`))
      const e = iniBytes(kv.get(`expect${i}`))
      const p = iniBytes(kv.get(`patch${i}`))
      if (e.length !== p.length || !p.length) return `Patch ${i}: the loader wants \`Expect\` and \`Patch\` with the same number of bytes.`
      if (p.some((_, k) => !mem.has(va + k))) return `Patch ${i} at ${hx(va)}: I only know the five places this mission names (140001049, 140001079, 14000118F, 1400014CC, 1400016F7).`
      if (e.some((x, k) => x !== mem.get(va + k))) return `\`Expect${i}\` is not what the program has at ${hx(va)}: that is \`${hexList(p.map((_, k) => mem.get(va + k)!))}\`. The loader would give up after five seconds.`
      p.forEach((x, k) => mem.set(va + k, x))
    }
    if (kv.has('hold') && (iniAddr(kv.get('hold')) !== 0x140002470 || hexList(iniBytes(kv.get('holdbytes'))).slice(0, 5) !== '55 48'))
      return 'This program is not packed, so hold it on its own entry point: `Hold=140002470`, `HoldBytes=55 48 89 E5 48`.'
    return spyguardCode((va) => [mem.get(va)!, mem.get(va + 1)!])
  }
  const seal = find(f, [...'LENACRC1'].map((c) => c.charCodeAt(0)))
  if (seal < 0 || offOrNull(f, SG.silent) === null || !eq(f, vaToOffset(f, 0x140002470), [0x55, 0x48, 0x89, 0xe5])) return 'This is not spyguard64.exe.'
  const at = (va: number) => [f[vaToOffset(f, va)], f[vaToOffset(f, va) + 1]]
  const code = spyguardCode(at)
  if (code) return code
  const loud = at(SG.loud)
  const crcOk = crc32(f, seal + 8) === u32(f, seal + 8)
  if (!crcOk && !((loud[0] === 0x90 && loud[1] === 0x90) || ((loud[0] === 0x75 || loud[0] === 0xeb) && loud[1] === 0x00)))
    return 'Your patches are right, and the program will not run them: it computes a CRC32 over its own file at start, sees that the file changed, says “Error 0x1F: SpyGuard 64 is damaged. Please reinstall it.” and quits. Patch the compare at 1400014CC, or make the CRC come out right.'
  const silent = at(SG.silent)
  const text = vaToOffset(f, 0x140001000)
  let sum = 0
  for (let i = 0; i < 0xe000; i++) sum = (sum + f[text + i]) >>> 0
  if (sum !== u32(f, seal + 12) && silent[0] !== 0xeb)
    return 'It starts clean now. Wait a second and a half: all three buttons go grey, with no message. A second check adds up the bytes of `.text` in the file, on a timer. Patch the `jne` at 1400016F7, or make the sum come out right.'
  return null
}

// ---- s10 Polymorphic (buttonsmith64.exe). Proof: targets/solutions/test_buttonsmith64.py.
const BS = { start: 0x14001902b, count: 0x1581, lena: 0x140019000, raw: 0x12c00, inline: 0x140019038, crcJe: 0x140019709, oep: 0x1400017f0, flag: 0x1400011ca, dbl: 0x140001023 }
/** the first decryption loop of this build (seed 35), one byte */
export function bsLoop1(x: number, cl: number): number {
  x ^= 0xc1
  x = (x - 0xc0) & 255
  x ^= 0xde
  x = (x - 0x4a) & 255
  x ^= cl
  x = ((x << 3) | (x >> 5)) & 255
  x = ((x >> 1) | (x << 7)) & 255
  return x ^ 255
}
export const bsCl = (va: number) => (BS.count - (va - BS.start)) & 255
export function bsDecrypt(f: Uint8Array, va: number, n: number): number[] {
  const o = BS.raw + (va - BS.lena)
  return Array.from({ length: n }, (_, i) => bsLoop1(f[o + i], bsCl(va + i)))
}
export function buttonsmithKey(name: string): string {
  let a = 0x811c9dc5
  let b = 0x35
  for (const ch of name.toUpperCase()) {
    const c = ch.charCodeAt(0) & 255
    a = Math.imul(a ^ c, 0x01000193) >>> 0
    b = (Math.imul(b, 31) + c) >>> 0
  }
  return `BS64-${a.toString(16).toUpperCase().padStart(8, '0')}-${(b & 0xffff).toString(16).toUpperCase().padStart(4, '0')}`
}

export function checkButtonsmith(f: Uint8Array): string | null {
  if (!isPe(f)) {
    if (f.length > 4096 || f.some((b) => b === 0)) return 'Upload the inlined `buttonsmith64.exe`, or a `buttonsmith.key`.'
    const txt = new TextDecoder().decode(f)
    const get = (k: string) => (txt.match(new RegExp(`^\\s*${k}\\s*=\\s*(.*?)\\s*$`, 'im')) ?? [])[1] ?? ''
    if (!/^\s*\[Key\]\s*$/im.test(txt)) return 'A key file needs a `[Key]` section with `Name=` and `Code=`.'
    const name = get('Name')
    const code = get('Code').toUpperCase()
    if (!name) return '`Name=` is empty: the program does not even look at the code then.'
    const want = buttonsmithKey(name)
    if (code === want) return null
    if (code.slice(0, 13) === want.slice(0, 13)) return 'The first part is right, so the program believes it is registered. The second check compares the last four characters, finds them wrong and ends the program without a word. We ran exactly that: no window.'
    return 'That code does not match the name. The program stays a trial.'
  }
  if (f.length < BS.raw + 0x1600 || !eq(f, BS.raw, [0xfc, 0x48, 0x8d, 0x35]) || f[BS.raw + 0x10] !== 0xac) return 'This is not buttonsmith64.exe (or the first loop was changed in the file: change it in the debugger only).'
  const first = bsDecrypt(f, BS.inline, 0x28)
  const rawAt = BS.raw + (BS.inline - BS.lena)
  if (first[0] === 0x48 && first[1] === 0x8d && first[2] === 0x35 && first[3] === 0x21) {
    const tail = BS.raw + (0x1400190a6 - BS.lena)
    if (!eq(f, tail, [0xc9, 0x80, 0x0a, 0xe9, 0xc8]))
      return 'You changed the jump at 1400190A6. That byte is decrypted twice, by two different loops, and then the stub wipes itself anyway. Put the inline where the second loop starts: 140019038.'
    return 'At 140019038 the second loop is still there after decryption, so this is the trial. Your inline has to appear there once the first loop has run.'
  }
  if (f[rawAt] === 0xc6 && f[rawAt + 1] === 0x05)
    return 'You wrote the plain opcodes into the file. The first loop “decrypts” them into garbage and the program crashes. Run them through the loop backwards first: at 140019038 the file must hold `DB 48 E6 …` for `C6 05 8B …`.'
  const writes = new Map<number, number>()
  let p = 0
  let dest = -1
  while (p < 0x28) {
    const va = BS.inline + p
    if (first[p] === 0xc6 && first[p + 1] === 0x05 && p + 7 <= 0x28) {
      writes.set(va + 7 + (((first[p + 2] | (first[p + 3] << 8) | (first[p + 4] << 16) | (first[p + 5] << 24)) | 0)), first[p + 6])
      p += 7
    } else if (first[p] === 0xe9 && p + 5 <= 0x28) {
      dest = va + 5 + ((first[p + 1] | (first[p + 2] << 8) | (first[p + 3] << 16) | (first[p + 4] << 24)) | 0)
      break
    } else if (first[p] === 0x90) p++
    else return `After the first loop, the bytes at ${hx(va)} come out as \`${hexList(first.slice(p, p + 6))}\`. I can follow \`mov byte [address], value\` (\`C6 05\`) and a final \`jmp\` (\`E9\`), nothing else.`
  }
  if (dest !== BS.oep) return dest < 0 ? 'Your inline never jumps to the OEP.' : `Your inline jumps to ${hx(dest)}. The OEP is 1400017F0, and the distance counts from the end of the \`jmp\`.`
  if (!writes.get(BS.flag)) return 'The inline has to write `01` to 1400011CA: the flag that starts at 0 (“always start unregistered”).'
  if (writes.get(BS.dbl) !== 0xeb) return 'Registered, and then the program ends without a window: the double check at 140001025 sees there is no key. The `je` at 140001023 must become `EB`.'
  const stored = u32(f, f.length - 4)
  const je = bsDecrypt(f, BS.crcJe, 6)
  const jePatched = (je[0] === 0x90 && je[1] === 0xe9 && je[2] === 0xc9) || (je[0] === 0xe9 && je[1] === 0xca)
  if (crc32(f.subarray(0, f.length - 4)) !== stored && !jePatched)
    return 'The inline is right. And the stub says “Protection error: this file has been changed or damaged.”: it compares the CRC32 of the file with the file’s last four bytes. Write the new CRC there, or turn the `je` at 140019709 into a `jmp` (encrypted like the rest).'
  return null
}

// ---- s11 Before main (starfield64.exe + lena38.dll). Proof: targets/solutions/test_starfield64.py.
const sfKey = (va: number) => (0x51 + 0x0f * (va - 0x140001000)) & 255
/** bytes of .text as they are after the stub decrypted them (this file has file offset = RVA) */
export const sfPlain = (f: Uint8Array, va: number, n: number) => Array.from({ length: n }, (_, i) => f[va - 0x140000000 + i] ^ sfKey(va + i))

export function checkStarDll(f: Uint8Array): string | null {
  if (!isPe(f) || find(f, [...'Debugger detected by lena38.dll'].map((c) => c.charCodeAt(0))) < 0) return 'Upload your patched `lena38.dll`.'
  const e = [...f.slice(0x400, 0x416)]
  const orig = [0x55, 0x56, 0x48, 0x81, 0xec, 0xd8, 0x00, 0x00, 0x00, 0x48, 0x8d, 0xac, 0x24, 0x80, 0x00, 0x00, 0x00, 0x83, 0xfa, 0x01, 0x75, 0x6b]
  if (eq(f, 0x400, [0xb8, 0x01, 0x00, 0x00, 0x00, 0xc3])) return null
  const same = (to: number) => orig.slice(0, to).every((b, i) => e[i] === b)
  if (same(20) && e[20] === 0xeb && e[21] === 0x6b) return null
  if (same(22)) return 'The entry point at 10001000 is untouched: it still runs its three checks every time the DLL is loaded.'
  if ((e[0] === 0x33 || e[0] === 0x31) && e[1] === 0xc0 && e[2] === 0xc3) return 'Your entry point returns 0. To Windows that means “this DLL failed to start”, and `LoadLibraryA` gives up on it. We ran it: no star window. It has to return 1: `mov eax, 1` / `ret`.'
  if (e[0] === 0xc3) return 'A bare `ret` returns whatever happens to be in `eax`. The entry point must return 1: `B8 01 00 00 00 C3`.'
  return 'I do not follow that change. File offset 400 is the entry point (10001000): `B8 01 00 00 00 C3` there, or `EB` over the `75` at offset 414.'
}

export function checkStarExe(f: Uint8Array): string | null {
  if (!isPe(f) || f.length !== 110592 || !eq(f, 0, [0x4d, 0x5a, 0x41, 0x52, 0xe9]) || find(f, [...'LENACFG!'].map((c) => c.charCodeAt(0))) < 0) return 'Upload the packed `starfield64.exe` with your patches (not a dump).'
  const tlsCall = f[0x195fd] === 0x90 && f[0x195fe] === 0x90
  const tlsRet = sfPlain(f, 0x140001000, 1)[0] === 0xc3
  if (!tlsCall && !tlsRet) {
    if (f[0x1000] === 0xc3) return 'A plain `C3` at file offset 1000 is decrypted by the stub into something else. The key for that first byte is 51: write `92`.'
    return 'With your DLL in place the next box still comes: “Starfield 64 (TLS): Debugger detected!” The stub calls the TLS callbacks at 1400195FD, and the third one (140001000) asks `CheckRemoteDebuggerPresent`.'
  }
  const jne = sfPlain(f, 0x140001093, 6)
  if (!jne.every((b) => b === 0x90)) {
    if ([...f.slice(0x1093, 0x1099)].every((b) => b === 0x90)) return 'Six plain `90` at file offset 1093: the stub decrypts them into garbage and the program dies with an access violation (C0000005, we ran it). Encrypt them: the key at 140001093 is EE and grows by 0F per byte.'
    return 'DLL passed, TLS passed, and then the program’s own box: “Starfield 64: Debugger detected!” The `jne` at 140001093 has to go, six bytes, encrypted.'
  }
  if (!(f[0x193b6] === 0x90 && f[0x193b7] === 0x90))
    return 'It runs in a debugger now. But the stub still hides its thread at 1400193B6: any breakpoint after that is never reported to you (our debugger waited 20 seconds and heard nothing). NOP that `call rax`.'
  return null
}

// ---- s12 Layers (worldclock64.exe). Proof: targets/solutions/test_worldclock64.py.
export function checkWorldclockDump(f: Uint8Array): string | null {
  if (!isPe(f)) return 'This is not worldclock64.exe.'
  const stub = offOrNull(f, 0x140019000)
  const cmp = offOrNull(f, 0x14001b000)
  const oep = offOrNull(f, 0x140001660)
  if (stub === null || cmp === null || oep === null || !eq(f, cmp, [0x48, 0xb8, 0x23, 0xb1, 0x01, 0x40, 0x01]) || !eq(f, stub + 1, [0x50, 0x51, 0x52])) return 'This is not worldclock64.exe (leave the sections in: the uploader looks at them).'
  const ep = entryVa(f)
  if (ep === 0x14001b000) return 'This is the file as it came: the entry point is the compressor’s disguise at 14001B000.'
  if (ep === 0x140019000)
    return 'That is the halfway dump: the compressor is gone and the entry point is the protector at 140019000. It runs, and it still starts itself a second time. Now walk the protector to the real OEP and dump there.'
  if (ep !== 0x140001660) return `The entry point is ${hx(ep)}. The OEP is the value the stub pushes at 14001A03B: read it at 14001A042.`
  if (!eq(f, oep, [0x55, 0x48, 0x89, 0xe5]))
    return `The entry point is right and the code there is wrong: \`${hexList([...f.slice(oep, oep + 4)])}\` where \`55 48 89 E5\` belongs. The key for \`.text\` is a sum over the protector’s own code in memory. Something changed a byte of it before 140019A41: a software breakpoint left in, or NOPs from the script. Start again and keep the stub as it is.`
  return importsVerdict(f, 60)
}

// ---- s13 Hide and seek (hideme64.exe). Proof: targets/solutions/test_hideme64.py.
export const HIDEME_CODE = [0x66, 0xc7, 0x03, 0x56, 0x59, 0xff, 0xe3]
export function hidemeKeyfile(name: string, machine: number[]): Uint8Array {
  return new Uint8Array([...[...name].map((c, i) => c.charCodeAt(0) ^ ((0x5a + i) & 255)), 0xf1, ...machine, ...HIDEME_CODE])
}
export function checkHidemeKey(f: Uint8Array): string | null {
  if (isPe(f)) return 'Upload the keyfile, `hideme64.key`, not the program.'
  if (f.length < 12) return `${f.length} bytes. The program checks the size first: under 12 (hex C) it does not even read the file.`
  const m = f.findIndex((b) => (b ^ 0x3d) === 0xcc)
  if (m < 0) return 'No marker. The program XORs every byte with 3D and looks for the first one that comes out as CC. Without one it goes straight to the end.'
  if (m === 0) return 'The marker is the first byte, so the name in front of it is empty.'
  const name = [...f.slice(0, m)].map((b, i) => b ^ ((0x5a + i) & 255))
  if (name.some((c) => c < 0x20 || c > 0x7e))
    return `The ${m} bytes before the marker are the name: byte number i XOR (5A + i), counting from 0. Yours decode to something unprintable. (A name byte that happens to encode to F1 would be taken for the marker too.)`
  if (f.length < m + 12) return `After the marker at offset ${hx(m)} the program reads 2 + 2 + 7 bytes. Your file has ${f.length - m - 1}.`
  const code = [...f.slice(m + 5, m + 12)]
  const sum = code.reduce((a, b) => a + b, 0)
  const who = String.fromCharCode(...name)
  if (sum !== 0x3c1) return `Name “${who}”, marker, machine bytes: fine. The last 7 bytes add up to ${hx(sum)}, and the program wants 3C1 before it jumps into them.`
  if (!code.every((b, i) => b === HIDEME_CODE[i]))
    return `The 7 bytes add up to 3C1, so the program jumps into them. But what do they do? They must put \`56 59\` back at \`[rbx]\` and jump there. We ran two other sets with the right sum (one starting with \`ud2\`, one that only does \`jmp rbx\`): the exception handler catches the fall and the window stays UNREGISTERED.`
  return null
}

/**
 * weekplanner64.exe, mission "Name things": the serial for a name. Every character of the name in capitals that is not
 * a space gives character * K - 1; the sum (32 bits) is printed in decimal after "WPK-". K is 9C4 for WeekPlanner;
 * the vendor's other products use the same scheme with another K (proof: targets/solutions/test_weekplanner64_ghidra.py).
 */
export function weekplannerSerial(name: string, k = 0x9c4): string {
  let a = 0
  for (const ch of name.toUpperCase()) {
    const c = ch.charCodeAt(0) & 0xff
    if (c !== 0x20) a = (a + Math.imul(c, k) - 1) >>> 0
  }
  return `WPK-${a}`
}

/**
 * timeclock64.exe, mission "Keygen from pseudo-code": the serial for a name on the machine with that ID (8 hex digits).
 * The same steps as targets/tools/timeclock_keygen.py (proof: targets/solutions/test_timeclock64_ghidra.py).
 */
export function timeclockSerial(name: string, machineId: string): string {
  const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const n = weekplannerSerial(name, 0x3e9).slice(4)
  const groups: string[] = []
  for (let g = 0; g < 5; g++) {
    let x = g * 0x101 + 0x1505
    for (const ch of machineId.toUpperCase()) x = ((ch.charCodeAt(0) & 0xff) ^ Math.imul(x, 0x21)) >>> 0
    groups.push([0, 5, 10, 15, 20].map((s) => ALPHABET[(x >>> s) & 0x1f]).join(''))
  }
  return `${n}-TC-${groups.join('-')}`
}

// ---- Script the tools (whisper64.exe). targets/solutions/test_whisper64.py; the strings are those of targets/whisper_gen.py
export const WHISPER_STRINGS = [
  'Whisper 64 - Blinksoft secure notes',
  'build 4.2.117 (retail)',
  '------------------------------------',
  'Password: ',
  'Wrong password.',
  'Access granted. Opening the vault...',
  'tuesday-is-patch-day',
  '--crew-diag',
  'diagnostics mode',
  'licence server: lic.blinksoft.example/v2/activate',
  'update channel: beta-ring-3',
  'registry: HKCU\\Software\\Blinksoft\\Whisper',
  'key file: %APPDATA%\\Blinksoft\\whisper.key',
  'vault: 3 notes',
  'note 1: the master key is under the plant',
  'note 2: call patchwork about the dongle',
  'note 3: never ship the debug build',
  'This build has expired. Contact sales.',
  'debugger found, bye',
  'usage: whisper64.exe [options]',
  'BLINK-INTERNAL-7731',
  'support@blinksoft.example',
]
/** whisper64.exe: decrypt string number i straight from the file (table at file offset D680, blob at D410) */
export function whisperDecrypt(f: Uint8Array, i: number): string {
  const t = 0xd680 + 4 * i
  const off = f[t] | (f[t + 1] << 8)
  const len = f[t + 2]
  const key = f[t + 3]
  let s = ''
  for (let j = 0; j < len; j++) {
    const v = f[0xd410 + off + j] ^ key ^ 0xa5
    s += String.fromCharCode((((v << 3) | (v >> 5)) - key - j * 5) & 0xff)
  }
  return s
}
/** the student's list of decrypted strings (the output of their script, any layout): all 22 must be in it */
export function checkWhisperStrings(f: Uint8Array): string | null {
  if (isPe(f)) return 'That is the program. Hand in the text your script printed: the 22 decrypted strings.'
  let text = new TextDecoder(f[0] === 0xff && f[1] === 0xfe ? 'utf-16le' : 'utf-8').decode(f)
  text = text.replace(/\\\\/g, '\\') // x64dbg's log doubles every backslash
  if (text.trim().length === 0) return 'The file is empty.'
  const missing = WHISPER_STRINGS.map((s, i) => (text.includes(s.trim()) ? -1 : i)).filter((i) => i >= 0)
  if (missing.length === 0) return null
  if (missing.length === WHISPER_STRINGS.length) return 'Not one of the 22 strings is in there. Is this the output of the script?'
  const dyn = [0, 1, 2, 18]
  if (missing.length === 18 && dyn.every((i) => !missing.includes(i)))
    return 'Four strings: the ones the program decrypts when it runs under a debugger. That is the logging breakpoint. The other 18 never ran. Decrypt them without running them.'
  if (missing.every((i) => [0, 1, 2, 20, 21].includes(i)))
    return `${22 - missing.length} of 22. Missing: number ${missing.join(', ')}. Those are the ones no call site asks for with a constant. The table still has them: walk the table too.`
  return `${22 - missing.length} of 22. Missing: number ${missing.join(', ')}.`
}

// ---- Hook it live (lockbox64.exe). targets/solutions/test_lockbox64.py; the values are those of targets/lockbox_gen.py
export const LOCKBOX = { host: 'BLINK-QA-07', pin: '58213', vault: 'VAULT: K7Q2-MX4D-0FF1 (gate code, building C)', pinHash: 0x0b4b2f27 }
const fnv32 = (b: number[]) => b.reduce((h, c) => Math.imul(h ^ c, 0x01000193) >>> 0, 0x811c9dc5)
/** lockbox64.exe's check_pin(): five digits, hashed, compared with a constant */
export function lockboxPinOk(pin: string): boolean {
  if (!/^[0-9]{5}$/.test(pin)) return false
  let h = fnv32([...pin].map((c) => c.charCodeAt(0)))
  for (let i = 0; i < 64; i++) h = ((rol32(h, 5) ^ Math.imul(h, 0x9e3779b1)) + i) >>> 0
  return h === LOCKBOX.pinHash
}
/** what lockbox64.exe's open_vault() makes of its 45 encrypted bytes (at file offset `at`) for this machine name and PIN */
export function lockboxVault(f: Uint8Array, at: number, host: string, pin: string): string {
  let x = (fnv32([...host.toUpperCase()].map((c) => c.charCodeAt(0))) ^ Math.imul(Number(pin), 0x9e3779b1)) >>> 0
  if (!x) x = 1
  let s = ''
  for (let i = 0; i < 45; i++) {
    x = (x ^ (x << 13)) >>> 0
    x = (x ^ (x >>> 17)) >>> 0
    x = (x ^ (x << 5)) >>> 0
    s += String.fromCharCode(f[at + i] ^ (x & 0xff))
  }
  return s
}

// ---- Emulate the hard part (relay64.exe). targets/solutions/test_relay64.py
/** relay64.exe's serial for a name; debugged = the table it builds when the PEB says a debugger is attached */
export function relaySerial(name: string, debugged = false): string {
  const table: number[] = []
  let s = (0x5eed1e55 ^ (debugged ? 0x01010101 : 0)) >>> 0
  for (let i = 0; i < 256; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    table.push(s >>> 24)
  }
  const n = name.length
  let a = 0x13579bdf
  let b = 0x2468ace0
  let c = Math.imul(n, 0x01000193) >>> 0
  for (let r = 0; r < 4; r++)
    for (let i = 0; i < n; i++) {
      const ch = name.charCodeAt(i) & 0xff
      a = (rol32((a ^ table[(ch + i + r) & 255]) >>> 0, 5) + b) >>> 0
      b = (Math.imul(b ^ a, 0x9e3779b1) + table[(a >>> 8) & 255]) >>> 0
      c = (rol32((c + (a ^ b)) >>> 0, 11) ^ table[(b ^ ch) & 255]) >>> 0
    }
  const h = (v: number) => (v & 0xffff).toString(16).toUpperCase().padStart(4, '0')
  return `${h(a ^ (c >>> 16))}-${h(b ^ (a >>> 16))}-${h(c ^ (b >>> 16))}`
}

// ---- Let the solver do it (tumbler64.exe). targets/solutions/test_tumbler64.py
const TUMBLER_KEYS = [0x243f6a88, 0x85a308d3, 0x13198a2e, 0x03707344, 0xa4093822, 0x299f31d0]
const tumblerF = (y: number, h: number, r: number) =>
  (((Math.imul(rol32(y, 5), 0x9e3779b1) ^ (y >>> 7)) >>> 0) + ((TUMBLER_KEYS[r] ^ rol32(h, r * 5 + 1)) >>> 0)) >>> 0
export function tumblerHash(name: string): number {
  let h = 0x811c9dc5
  for (const ch of name.toUpperCase()) if (ch !== ' ') h = Math.imul(h ^ (ch.charCodeAt(0) & 0xff), 0x01000193) >>> 0
  return h
}
/** tumbler64.exe's check_key(), forwards */
export function tumblerCheck(name: string, key: string): boolean {
  const m = /^([0-9a-f]{8})-([0-9a-f]{8})$/i.exec(key.trim())
  if (!m) return false
  const h = tumblerHash(name)
  let x = parseInt(m[1], 16)
  let y = parseInt(m[2], 16)
  for (let r = 0; r < 6; r++) [x, y] = [y, (x ^ tumblerF(y, h, r)) >>> 0]
  return x === 0x0ffb1e55 && y === 0xc0def00d
}
/** the one key for a name: the six rounds run backwards from the two constants */
export function tumblerKey(name: string): string {
  const h = tumblerHash(name)
  let x = 0x0ffb1e55
  let y = 0xc0def00d
  for (let r = 5; r >= 0; r--) [x, y] = [(y ^ tumblerF(x, h, r)) >>> 0, x]
  const h8 = (v: number) => v.toString(16).toUpperCase().padStart(8, '0')
  return `${h8(x)}-${h8(y)}`
}

// ---- Follow the data (maze64.exe). targets/solutions/test_maze64.py
/** undo maze64.exe's h_mix and h_copy on its 9-byte table (at file offset `at`) */
export function mazeCode(f: Uint8Array, at: number): string {
  let s = ''
  for (let i = 0; i < 9; i++) s += String.fromCharCode(((f[at + i] - 3 * i - 7) & 0xff) ^ ((0x5a + 0x1d * i) & 0xff))
  return s
}

// ---- Go back in time (courier64.exe). The recorded run: tests/fixtures/courier
export const COURIER_NOTE = 'drop: locker 44, north station. burn this note'
/** undo courier64.exe's seal(): the stream comes out of the two 64-bit halves of the key */
export function courierOpen(keyHex: string, sealedHex: string): string {
  const M = (1n << 64n) - 1n
  const rol = (v: bigint, n: bigint) => ((v << n) | (v >> (64n - n))) & M
  const le = (h: string) => BigInt('0x' + (h.match(/../g) as string[]).reverse().join(''))
  let a = le(keyHex.slice(0, 16))
  let b = le(keyHex.slice(16, 32))
  let out = ''
  for (let i = 0; i < sealedHex.length / 2; i++) {
    a = (rol(a, 9n) + b) & M
    b = rol(b, 23n) ^ a
    out += String.fromCharCode(parseInt(sealedHex.substr(2 * i, 2), 16) ^ Number((a >> 24n) & 0xffn))
  }
  return out
}
/** a text file with the sealed line of one run and the 16 key bytes recovered from its trace */
export function checkCourier(bytes: Uint8Array): string | null {
  const lines = new TextDecoder().decode(bytes).split(/\r?\n/).map((l) => l.replace(/[\s-]/g, '').toLowerCase())
  const sealed = lines.find((l) => /^[0-9a-f]{92}$/.test(l))
  const key = lines.find((l) => /^[0-9a-f]{32}$/.test(l))
  if (!sealed) return 'No sealed line in there. It is the 92 hex characters the program printed, on a line of their own.'
  if (!key) return 'No key in there. 16 bytes as hex on a line of their own, e.g. the way db shows them.'
  if (/^0+$/.test(key)) return 'All zeros: that is the key after the wipe. Go further back.'
  if (courierOpen(key, sealed) !== COURIER_NOTE) return 'That key does not open that line. Both must come from the same run: the one you recorded.'
  return null
}

// ---- What did they fix? (notes64_v10.exe / notes64_v11.exe). targets/solutions/test_notes64_diff.py
/** what Notes 64 does with a .bnote file. fixed = v1.1 (the title length is clamped to 31) */
export function notesRun(f: Uint8Array, fixed: boolean): { ok: boolean; page: boolean; unlocked: number; records: number } {
  const doc = new Uint8Array(44 + 256) // title[32], unlocked, records, sum, and room for a title that runs on
  const view = new DataView(doc.buffer)
  const res = () => ({ ok: true, page, unlocked: view.getInt32(32, true), records: view.getInt32(36, true) })
  let page = false
  if (f.length < 4 || String.fromCharCode(...f.slice(0, 4)) !== 'BN01') return { ...res(), ok: false }
  let at = 4
  while (at + 2 <= f.length) {
    const type = f[at]
    const len = f[at + 1]
    if (at + 2 + len > f.length) return { ...res(), ok: false }
    view.setInt32(36, view.getInt32(36, true) + 1, true)
    if (type === 1) {
      const n = fixed ? Math.min(len, 31) : len
      doc.set(f.slice(at + 2, at + 2 + n), 0)
      doc[n] = 0
    } else if (type === 4) {
      if (view.getInt32(32, true) !== 0) page = true
    } else if (type !== 2 && type !== 3) return { ...res(), ok: false } // 3: a seal nobody has
    at += 2 + len
  }
  return res()
}
/** a .bnote file that opens the locked page in v1.0 and not in v1.1 */
export function checkNotesPoc(bytes: Uint8Array): string | null {
  const old = notesRun(bytes, false)
  if (!old.ok) return 'v1.0 says “Not a Notes file.” Start with BN01, then records: type, length, data. The length byte must not run past the end of the file.'
  if (!old.page) {
    if (old.unlocked !== 0) return 'The flag is set, but there is no page record after the title. Add a record of type 4 with length 0.'
    const titles: number[] = []
    for (let at = 4; at + 2 <= bytes.length; at += 2 + bytes[at + 1]) if (bytes[at] === 1) titles.push(bytes[at + 1])
    if (!titles.length) return 'No title record in there. The bug is in the title: type 1.'
    if (Math.max(...titles) <= 31) return 'That title fits. The buffer holds 32 bytes: go past it.'
    if (Math.max(...titles) === 32) return '32 bytes: only the terminating zero lands on the flag, and a zero unlocks nothing. One more byte.'
    return 'The title is long enough, but the flag is still 0. Byte 33 of the title is the one that lands on it: it must not be zero, and no later title may reset it.'
  }
  if (notesRun(bytes, true).page) return 'That opens the page in v1.1 as well?'
  return null
}

/* ---- Glasshouse 64 (h01): a memory dump of the unpacked program ---- */
export const GLASSHOUSE_PHRASE = '58313126-9781EE4C'
/** null when the bytes are a dump of glasshouse64.exe taken after the stub finished, else what is wrong with them */
export function checkGlasshouseDump(f: Uint8Array): string | null {
  const at = (off: number, hex: string) => hex.split(' ').every((h, i) => f[off + i] === parseInt(h, 16))
  if (f.length === 89600) return 'That is the packed file from disk. The dump comes out of memory: run the Frida script.'
  if (f.length !== 0x1d000 || !at(0, '4d 5a')) return 'A dump of this program is 118784 bytes (its SizeOfImage) and starts with MZ.'
  if (!at(0x2290, '55 56 48 83 ec 28 48 8d 6c 24 20 89 ce')) return 'The code at 140002290 is not decrypted in this dump. It was taken before the stub finished.'
  if (!at(0x272d, '0f a2')) return 'The code at 14000272D is not what the unpacked program has there.'
  const slot = f.slice(0x15098, 0x150a0)
  if (slot.every((b) => b === 0)) return 'The import slots are still empty in this dump. It was taken before the stub filled them.'
  return null
}

/* ---- Greets 64 (h02): a file protected by the student's own protector ---- */
/** null when the file is greets64.exe protected the way the mission asks and would run, else what the crew found */
export function checkProtected(f: Uint8Array): string | null {
  const dv = new DataView(f.buffer, f.byteOffset, f.byteLength)
  if (f.length < 0x400 || f[0] !== 0x4d || f[1] !== 0x5a) return 'Not a PE file.'
  const pe = dv.getUint32(0x3c, true)
  if (pe !== 0x78 || f.length < 73216) return 'This is not greets64.exe with something added to it.'
  const opt = pe + 24
  const count = dv.getUint16(pe + 6, true)
  const table = opt + dv.getUint16(pe + 20, true)
  const entry = dv.getUint32(opt + 16, true)
  if (entry === 0x1480) return f.length === 73216 ? 'That is the naked file. Run your protector on it.' : 'The entry point is still the old one. Nothing would run your stub.'
  const last = table + 40 * (count - 1)
  const [vsize, rva, rawsize, raw] = [8, 12, 16, 20].map((o) => dv.getUint32(last + o, true))
  if (count !== 8 || entry < rva || entry >= rva + Math.max(vsize, 1)) return 'The entry point must be inside one new section at the end.'
  if (rva !== 0x18000) return 'The new section must start at the next free page: RVA 18000.'
  if (raw + rawsize > f.length || raw % 0x200 !== 0) return 'The new section’s file offset is off: it must be a multiple of 200h and inside the file.'
  if (!(dv.getUint32(last + 36, true) & 0x20000000)) return 'The new section is not executable (flag 20000000h).'
  if (dv.getUint32(opt + 56, true) !== 0x19000) return 'SizeOfImage does not cover your new section. It must be 19000.'
  const s = raw + (entry - rva)
  const pattern = '48 8d 15 . . . . b9 . . . . b0 . 30 02 04 . 48 ff c2 ff c9 75 f5 e9 . . . .'.split(' ')
  if (s + 30 > f.length || !pattern.every((h, i) => h === '.' || f[s + i] === parseInt(h, 16))) return 'The bytes at your entry point are not the 30-byte stub.'
  const lea = entry + 7 + dv.getInt32(s + 3, true)
  const size = dv.getUint32(s + 8, true)
  const key = f[s + 13]
  const step = f[s + 17]
  const jmp = entry + 30 + dv.getInt32(s + 26, true)
  if (lea !== 0x1000) return `The stub’s lea points at ${(0x140000000 + lea).toString(16).toUpperCase()}. The code starts at 140001000.`
  if (jmp !== 0x1480) return `The stub ends with a jump to ${(0x140000000 + jmp).toString(16).toUpperCase()}. The old entry point is 140001480.`
  if (size < 0xcb16 || size > 0xcc00) return `The stub decrypts ${size.toString(16).toUpperCase()}h bytes. The code is CB16h bytes long.`
  if (!(dv.getUint32(table + 36, true) & 0x80000000)) return 'mov_eax: “the code section is not writable. your stub dies on its first XOR with an access violation.”'
  if ([...f.slice(0x10a60, 0x10a68)].some((b) => b !== 0)) return 'mov_eax: “the TLS callbacks are still listed. Windows runs them before your stub, while they are still encrypted.”'
  if (step === 0) return 'patchwork: “step 0 is one key byte for the whole section. i do not even need the tool for that.”'
  let h = 0x811c9dc5
  for (let i = 0; i < 0xcc00; i++) h = Math.imul(h ^ (i < size ? f[0x400 + i] ^ ((key + i * step) & 0xff) : f[0x400 + i]), 0x01000193) >>> 0
  if (h !== 0x38d0d124) return 'The stub would decrypt to something that is not the original code. Check that file and stub use the same key, step and length.'
  return null
}

/* ---- dropper64 (h03): the decrypted config of the sample ---- */
export const DROPPER_CONFIG = ['c2=update.blinksoft-cdn.example:8443', 'uri=/api/v2/checkin', 'campaign=GLASS-0412', 'mutex=Local\\blnk-0412', 'stage2=%TEMP%\\blnk_stage2.bin', 'sleep=45']
/** null when the text holds the six config lines in order (a "key ..." line in front is fine), else what is wrong */
export function checkDropperConfig(f: Uint8Array): string | null {
  if (f.length > 4096) return 'Too big for a config of six lines. The decrypted text, not the dump.'
  let text = new TextDecoder('utf-8').decode(f)
  if (f[0] === 0xff && f[1] === 0xfe) text = new TextDecoder('utf-16le').decode(f) // PowerShell's ">" writes UTF-16
  const lines = text.replace(/^\ufeff/, '').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('key '))
  if (!lines.some((l) => /^[a-z0-9]+=[ -~]+$/.test(l))) return 'No name=value lines in there. Wrong key, wrong offset or wrong length gives noise.'
  for (const want of DROPPER_CONFIG) if (!lines.includes(want)) return `The line that starts with “${want.split('=')[0]}=” is missing or different.`
  if (lines.length !== DROPPER_CONFIG.length) return 'There are lines in there that are not in the config.'
  return null
}

/* ---- Sprite 64 (h04): a file that makes the viewer call its hidden overlay ---- */
export const SPRITE_DEBUG = '1400012E0'
/** what sprite64.exe does with these bytes, as far as the proof needs it: refusal text, or the function it would call */
export function spriteRun(f: Uint8Array): { refuse?: string; crash?: string; pixels?: number; call?: string } {
  if (f.length < 10 || String.fromCharCode(...f.slice(0, 4)) !== 'BSPR') return { refuse: 'Not a sprite file.' }
  const w = f[4] | (f[5] << 8)
  const h = f[6] | (f[7] << 8)
  const colours = f[9]
  if (colours > 16) return { refuse: 'Too many colours.' }
  if (f.length < 10 + colours) return { refuse: 'The file ends too early.' }
  if (((w * h) & 0xffff) > 1024) return { refuse: 'Sprite too large.' }
  const pixels = Math.min(w * h, f.length - 10 - colours)
  // the pointer sits 1027 bytes after the first pixel (1024 pixels, 3 bytes of padding); the file may overwrite part of it
  const ptr = [f[8] === 1 ? 0x50 : 0xd0, f[8] === 1 ? 0x12 : 0x11, 0x00, 0x40, 0x01, 0, 0, 0]
  for (let i = 0; i < 8; i++) if (1027 + i < pixels) ptr[i] = f[10 + colours + 1027 + i]
  const call = ptr.reduceRight((a, b) => (a << 8n) | BigInt(b), 0n).toString(16).toUpperCase()
  if (colours === 0 && call !== SPRITE_DEBUG && w * h > 0) return { crash: 'division by zero', pixels, call }
  return { pixels, call }
}
/** null when the file makes the viewer print its debug overlay, else why it does not */
export function checkSpritePoc(f: Uint8Array): string | null {
  const r = spriteRun(f)
  if (r.refuse) return `The viewer says: “${r.refuse}”`
  if (r.pixels! > 1035) return `Your file writes ${r.pixels! - 1035} bytes past the pointer, into things you have not looked at. Stop after the pointer.`
  if (r.call === SPRITE_DEBUG) return null
  if (r.crash) return 'No colours: that is the other bug. It makes the viewer divide by zero. It crashes, it does not obey.'
  if (r.pixels! <= 1027) return 'The viewer loads it and draws it. Nothing after the pixel buffer was touched.'
  return `The viewer would call ${r.call} and crash. The overlay is at 1400012E0, and the pointer starts 1027 bytes after the first pixel.`
}
