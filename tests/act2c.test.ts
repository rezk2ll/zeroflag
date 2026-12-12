// Act 2, part three: code that runs before the entry point, layers, obfuscation.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { checkHidemeKey, checkStarDll, checkStarExe, checkWorldclockDump, hidemeKeyfile, sfPlain, vaToOffset } from '@/lib/checks'
import { s11 } from '@/content/missions/s11'
import { s12 } from '@/content/missions/s12'
import { s13 } from '@/content/missions/s13'

const load = (n: string) => new Uint8Array(readFileSync(`public/bin/${n}`))
const hexOf = (a: ArrayLike<number>) => Array.from(a, (b) => b.toString(16).padStart(2, '0')).join(' ')
const bytes = (h: string) => (h.replace(/\s/g, '').match(/../g) ?? []).map((x) => parseInt(x, 16))
const put = (f: Uint8Array, off: number, h: string) => { const g = f.slice(); g.set(bytes(h), off); return g }
const answers = (m: { steps: unknown[] }) => (m.steps as { kind: string; rounds?: { answer: string }[] }[]).filter((s) => s.kind === 'hex').flatMap((s) => s.rounds!.map((r) => r.answer))

describe('s11 Before main (starfield64.exe + lena38.dll)', () => {
  const exe = load('starfield64.exe')
  const dll = load('lena38.dll')
  const dv = new DataView(exe.buffer)
  const pe = dv.getUint32(0x3c, true)
  const D = put(dll, 0x400, 'b801000000c3')
  const HIDE: [number, string] = [0x193b6, '9090']
  const TLS: [number, string] = [0x195fd, '9090']
  const PROG: [number, string] = [0x1093, '7e6d9c8bbaa9']
  const many = (...ps: [number, string][]) => ps.reduce((g, [o, h]) => put(g, o, h), exe)
  it('has the header the mission describes', () => {
    expect(dv.getUint32(pe + 24 + 16, true)).toBe(0) // AddressOfEntryPoint
    expect(hexOf(exe.slice(0, 9))).toBe('4d 5a 41 52 e9 f7 8f 01 00') // pop r10 / push r10 / jmp 140019000
    expect(4 + 5 + 0x18ff7).toBe(0x19000)
    expect([dv.getUint32(pe + 24 + 32, true), dv.getUint32(pe + 24 + 36, true)]).toEqual([0x200, 0x200]) // section and file alignment
    expect(exe.length).toBe(dv.getUint32(pe + 24 + 56, true)) // file size = SizeOfImage
    expect([dv.getUint32(pe + 24 + 112 + 8, true), dv.getUint32(pe + 24 + 112 + 12, true)]).toEqual([0, 0]) // no import directory
    expect(dv.getUint32(0x3c, true)).toBe(pe)
  })
  it('has the code the mission quotes', () => {
    expect(hexOf(exe.slice(0x193b6, 0x193b8))).toBe('ff d0') // call rax: NtSetInformationThread
    expect(hexOf(exe.slice(0x193ab, 0x193b0))).toBe('ba 11 00 00 00') // mov edx, 11: ThreadHideFromDebugger
    expect(hexOf(exe.slice(0x195fd, 0x195ff))).toBe('ff d0') // call rax: a TLS callback
    expect(hexOf(exe.slice(0x19683, 0x19686))).toBe('48 ff e1') // jmp rcx
    expect(hexOf(sfPlain(exe, 0x140001000, 1))).toBe('55')
    expect(hexOf(sfPlain(exe, 0x140001023, 16))).toBe('ff 15 37 1e 01 00 85 c0 74 06 83 7d fc 00 75 06') // CheckRemoteDebuggerPresent ... jne
    expect(hexOf(sfPlain(exe, 0x140001093, 6))).toBe('0f 85 f7 00 00 00') // jne 140001190
    expect(hexOf(sfPlain(exe, 0x1400011ca, 7))).toBe('48 8b 05 ef 1b 01 00') // mov rax, [140012DC0]
    expect(hexOf(sfPlain(exe, 0x1400011da, 2))).toBe('ff 10') // call [rax]
    expect(hexOf(sfPlain(exe, 0x1400011e9, 13))).toBe('65 48 8b 04 25 60 00 00 00 0f b6 40 02') // PEB.BeingDebugged
    expect(hexOf(dll.slice(0x400, 0x416))).toBe('55 56 48 81 ec d8 00 00 00 48 8d ac 24 80 00 00 00 83 fa 01 75 6b')
    expect(hexOf(dll.slice(0x41f, 0x421))).toBe('ff 15')
    expect(hexOf(dll.slice(0x43e, 0x440))).toBe('ff 15')
    expect(hexOf(dll.slice(0x466, 0x46b))).toBe('ba 07 00 00 00') // ProcessDebugPort
    for (const s of ['OLLYDBG', 'WinDbgFrameClass', 'LenaFindWindowA']) expect(Buffer.from(dll).includes(s), s).toBe(true)
  })
  it('does the arithmetic the mission asks for', () => {
    expect(answers(s11)).toEqual(['51', '92', 'ee', '7e', '6d'])
    expect(0xc3 ^ 0x51).toBe(0x92)
    expect((0x51 + 0x0f * 0x93) & 255).toBe(0xee)
    expect(hexOf(bytes('909090909090').map((b, i) => b ^ ((0x51 + 0x0f * (0x93 + i)) & 255)))).toBe('7e 6d 9c 8b ba a9')
  })
  it('accepts the patches that ran under a debugger in the VM', () => {
    expect(checkStarDll(D)).toBeNull()
    expect(checkStarDll(put(dll, 0x414, 'eb'))).toBeNull()
    expect(checkStarExe(many(HIDE, TLS, PROG))).toBeNull()
    expect(checkStarExe(many(HIDE, [0x1000, '92'], PROG))).toBeNull()
  })
  it('reports each check in the order it fired', () => {
    expect(checkStarDll(dll)).toMatch(/untouched/)
    expect(checkStarDll(put(dll, 0x400, '33c0c3'))).toMatch(/returns 0/)
    expect(checkStarDll(put(dll, 0x400, 'c3'))).toMatch(/bare/)
    expect(checkStarDll(exe)).toMatch(/Upload your patched/)
    expect(checkStarExe(exe)).toMatch(/\(TLS\)/)
    expect(checkStarExe(many(PROG))).toMatch(/\(TLS\)/)
    expect(checkStarExe(many([0x1000, 'c3']))).toMatch(/write `92`/)
    expect(checkStarExe(many(TLS))).toMatch(/own box/)
    expect(checkStarExe(many(TLS, [0x1093, '909090909090']))).toMatch(/C0000005/)
    expect(checkStarExe(many(TLS, PROG))).toMatch(/hides its thread/)
    expect(checkStarExe(dll)).toMatch(/packed/)
  })
})

describe('s12 Layers (worldclock64.exe)', () => {
  const exe = load('worldclock64.exe')
  const fx = (n: string) => new Uint8Array(readFileSync(`tests/fixtures/worldclock/${n}`))
  const sec = (f: Uint8Array, name: string) => {
    const dv = new DataView(f.buffer, f.byteOffset)
    const pe = dv.getUint32(0x3c, true)
    const o = pe + 24 + dv.getUint16(pe + 20, true)
    for (let i = 0; i < dv.getUint16(pe + 6, true); i++) {
      const nm = String.fromCharCode(...f.slice(o + 40 * i, o + 40 * i + 8)).replace(/\0+$/, '')
      if (nm === name) return { rva: dv.getUint32(o + 40 * i + 12, true), raw: dv.getUint32(o + 40 * i + 20, true), size: dv.getUint32(o + 40 * i + 16, true) }
    }
    throw new Error(name)
  }
  const at = (f: Uint8Array, va: number, n: number) => {
    for (const s of ['.shield', '.lcmp']) {
      const x = sec(f, s)
      if (va - 0x140000000 >= x.rva && va - 0x140000000 < x.rva + x.size) return hexOf(f.slice(x.raw + va - 0x140000000 - x.rva, x.raw + va - 0x140000000 - x.rva + n))
    }
    throw new Error('va')
  }
  it('has the unencrypted code the mission quotes', () => {
    const dv = new DataView(exe.buffer)
    const pe = dv.getUint32(0x3c, true)
    expect(dv.getUint32(pe + 40, true)).toBe(0x1b000)
    expect([dv.getUint32(pe + 24 + 112 + 96, true), dv.getUint32(pe + 24 + 112 + 100, true)]).toEqual([0x12d90, 0x220]) // data directory 12: the IAT
    expect(at(exe, 0x14001b000, 12)).toBe('48 b8 23 b1 01 40 01 00 00 00 ff e0') // movabs rax, 14001B123 / jmp rax
    expect(at(exe, 0x14001b123, 4)).toBe('53 56 57 55') // push rbx, rsi, rdi, rbp
    expect(at(exe, 0x14001b1ea, 6)).toBe('5d 5f 5e 5b ff e0') // pops, jmp rax
    expect(at(exe, 0x140019000, 4)).toBe('9c 50 51 52') // pushfq, push rax, rcx, rdx
    expect(at(exe, 0x14001902b, 18)).toBe('e8 00 00 00 00 e8 01 00 00 00 e9 eb 01 c7 48 83 c4 10') // junk 1
    expect(at(exe, 0x14001909c, 2)).toBe('0f 31') // rdtsc
    expect(at(exe, 0x1400190bd, 2)).toBe('0f 31')
    expect(at(exe, 0x1400190cb, 12)).toBe('48 3d ff ff ff 00 0f 87 57 02 00 00') // cmp rax, FFFFFF / ja 14001932E
    expect(at(exe, 0x14001932e, 3)).toBe('31 e4 50') // xor esp, esp / push rax
    expect(at(exe, 0x1400191b4, 3)).toBe('80 38 cc') // cmp byte [rax], CC
    expect(at(exe, 0x14001928f, 5)).toBe('ba 37 de c0 5e') // mov edx, 5EC0DE37
    expect(at(exe, 0x140019294, 2)).toBe('01 fa') // add edx, edi
    expect(at(exe, 0x1400192c3, 4)).toBe('48 8b 42 48') // mov rax, [rdx+48]: Dr0
    expect(at(exe, 0x14001a03a, 2)).toBe('9d ff') // popfq, push [...]
    expect(at(exe, 0x14001a03b, 7)).toBe('ff 35 01 00 00 00 c3') // push [14001A042] / ret
  })
  it('does the arithmetic the mission asks for', () => {
    expect(answers(s12)).toEqual(['10', '6', '3000', '7'])
    expect(0xbb8).toBe(3000)
  })
  it('prints the junk patterns of the script that is in the repo', () => {
    const script = readFileSync('targets/tools/deobf37.txt', 'utf8')
    const body = (s12.steps as { body?: string }[]).map((s) => s.body ?? '').join('\n')
    for (const p of ['E800000000E801000000E9EB01C74883C410', '9C504831C07401E8589D', 'EB020F0B', '9C4887C94887D2488D6424009D']) {
      expect(script.includes(p), p).toBe(true)
      expect(body.includes(p), p).toBe(true)
    }
  })
  it('accepts the dump that ran as one process in the VM, and names the others', () => {
    expect(checkWorldclockDump(fx('worldclock64_dump_SCY.exe'))).toBeNull()
    expect(checkWorldclockDump(exe)).toMatch(/as it came/)
    expect(checkWorldclockDump(fx('worldclock64_half_SCY.exe'))).toMatch(/halfway dump/)
    expect(checkWorldclockDump(fx('worldclock64_badhash_SCY.exe'))).toMatch(/55 48 89 E9/)
    expect(checkWorldclockDump(load('starfield64.exe'))).toMatch(/not worldclock64/)
  })
})

describe('s13 Hide and seek (hideme64.exe)', () => {
  const exe = load('hideme64.exe')
  const at = (va: number, n: number) => hexOf(exe.slice(vaToOffset(exe, va), vaToOffset(exe, va) + n))
  const M = [0x4c, 0x41, 0xe1, 0x6e] // the lab VM's machine bytes
  it('has the bytes the mission quotes', () => {
    expect(vaToOffset(exe, 0x140001799)).toBe(0xb99)
    expect(at(0x14000161c, 12)).toBe('eb 02 81 84 53 74 04 75 02 81 84 56') // jmp +2, junk, push rbx, je/jne, junk, push rsi
    expect(at(0x1400017b6, 4)).toBe('eb 01 e8 53') // jmp +1, a lone E8, push rbx
    expect(at(0x1400015f0, 6)).toBe('8b 05 cd 00 00 00') // mov eax, [1400016C3]
    expect(at(0x1400015f8, 6)).toBe('81 e9 81 84 31 c0') // sub ecx, C0318481
    expect(at(0x140001606, 7)).toBe('44 01 05 06 00 00 00') // add [140001613], r8d
    expect(at(0x140001612, 1)).toBe('e9') // jmp to the C runtime
    expect(at(0x1400016c3, 4)).toBe('81 84 31 c0')
    expect(at(0x140001799, 9)).toBe('31 c9 eb 00 e8 14 00 00 00') // xor ecx, ecx / jmp +0 / call 1400017B6
    expect(0x14000179d + 5 + 0x14).toBe(0x1400017b6)
    expect(at(0x140001a5f, 4)).toBe('ff e0 56 59') // jmp rax / push rsi / pop rcx
    expect(exe.slice(vaToOffset(exe, 0x14000161c), vaToOffset(exe, 0x140001aa5)).reduce((a, b) => a + b, 0) & 255).toBe(0xaa)
    for (const s of ['Thank you for registering!', 'license.key', 'Invalid keyfile!']) expect(Buffer.from(exe).includes(s), s).toBe(true)
    for (const s of ['hideme64.key', 'REGISTERED to']) expect(Buffer.from(exe).includes(s), s).toBe(false) // the real ones are encrypted
  })
  it('counts 152 pieces of obfuscation from the entry point on, like the VM run', () => {
    const dv = new DataView(exe.buffer)
    const pe = dv.getUint32(0x3c, true)
    const tsize = dv.getUint32(pe + 24 + dv.getUint16(pe + 20, true) + 16, true)
    const t = exe.slice(0x400, 0x400 + tsize)
    let n = 0
    for (const [p, len] of [['740475028184', 6], ['eb028184', 4], ['eb01e8', 3]] as [string, number][]) {
      const pat = bytes(p)
      for (let i = 0x5f0; i + pat.length <= t.length; i++) {
        if (pat.every((b, k) => t[i + k] === b)) { n++; t.fill(0x90, i, i + len); i += len - 1 }
      }
    }
    expect(n).toBe(152)
    const script = readFileSync('targets/tools/deobf40.txt', 'utf8')
    for (const p of ['740475028184', 'EB028184', 'EB01E8']) expect(script.includes(p), p).toBe(true)
  })
  it('does the arithmetic the mission asks for', () => {
    expect(answers(s13)).toEqual(['f1', '15', '1d', '3c1', '2', 'ebfe'])
    expect(0xcc ^ 0x3d).toBe(0xf1)
    expect('O'.charCodeAt(0) ^ 0x5a).toBe(0x15)
    expect('F'.charCodeAt(0) ^ 0x5b).toBe(0x1d)
    expect(0x66 + 0xc7 + 0x03 + 0x56 + 0x59 + 0xff + 0xe3).toBe(0x3c1)
  })
  it('prints the keyfile tool that was run', () => {
    const py = readFileSync('targets/tools/hideme_keyfile.py', 'utf8').trim()
    expect((s13.steps as { body?: string }[]).some((s) => s.body?.includes(py))).toBe(true)
  })
  it('accepts the keyfile shape that registered in the VM and explains the others', () => {
    const good = hidemeKeyfile('OFFBY1', M)
    expect(hexOf(good)).toBe('15 1d 1a 1f 07 6e f1 4c 41 e1 6e 66 c7 03 56 59 ff e3')
    expect(checkHidemeKey(good)).toBeNull()
    expect(checkHidemeKey(hidemeKeyfile('All Reversers Everywhere', M))).toBeNull()
    expect(hexOf(hidemeKeyfile('All Reversers Everywhere', M).slice(0, 24))).toBe('1b 37 30 7d 0c 3a 16 04 10 10 01 17 15 47 2d 1f 0f 19 15 1a 06 0a 02 14')
    expect(checkHidemeKey(good.slice(0, 11))).toMatch(/under 12/)
    expect(checkHidemeKey(good.map((b) => (b === 0xf1 ? 0xf0 : b)))).toMatch(/No marker/)
    expect(checkHidemeKey(new Uint8Array([...good.slice(0, 11), 0x0f, 0x0b, 0xff, 0xff, 0xff, 0xaa, 0x00]))).toMatch(/what do they do/)
    expect(checkHidemeKey(new Uint8Array([...good.slice(0, 17), 0xe2]))).toMatch(/add up to 3C0/)
    expect(checkHidemeKey(new Uint8Array([...bytes('4f46464259 31'), ...good.slice(6)]))).toMatch(/unprintable/)
    expect(checkHidemeKey(exe)).toMatch(/not the program/)
  })
})
