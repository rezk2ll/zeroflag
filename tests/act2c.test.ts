// Act 2, part three: code that runs before the entry point, layers, obfuscation.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { checkStarDll, checkStarExe, sfPlain } from '@/lib/checks'
import { s11 } from '@/content/missions/s11'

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
