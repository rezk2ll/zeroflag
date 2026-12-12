// Act 2, missions s07 and on. What the programs really do is proven in targets/solutions (run in the lab VM).
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { checkRegcleanLoader, regcleanSerial, vaToOffset } from '@/lib/checks'
import { s07 } from '@/content/missions/s07'

const load = (n: string) => new Uint8Array(readFileSync(`public/bin/${n}`))
const put = (f: Uint8Array, va: number, hex: string) => {
  const g = f.slice()
  const o = vaToOffset(g, va)
  hex.match(/../g)!.forEach((h, i) => (g[o + i] = parseInt(h, 16)))
  return g
}
const text = (s: string) => new TextEncoder().encode(s)
const bodies = (m: { steps?: unknown[] }) => JSON.stringify(m.steps)
const answers = (m: { steps?: unknown[] }) => (m.steps as { kind: string; rounds?: { answer: string }[] }[]).filter((s) => s.kind === 'hex').flatMap((s) => s.rounds!.map((r) => r.answer))

describe('s07 Patch it while it runs (regclean64.exe)', () => {
  const exe = load('regclean64.exe')
  const ini = (a: string, e: string, p: string, more = '') => text(`[Loader]\nTarget=regclean64.exe\n${more}Address1=${a}\nExpect1=${e}\nPatch1=${p}\n`)
  it('makes the serials the real program accepted', () => {
    expect(regcleanSerial('Lena')).toBe('RC-84935-F')
    expect(regcleanSerial('kestrel')).toBe('RC-04061-P')
    expect(regcleanSerial('mov_eax')).toBe('RC-20938-E')
    expect(regcleanSerial('patchwork')).toBe('RC-75578-O')
    expect(regcleanSerial('OFFBY1')).toBe('RC-51576-E')
  })
  it('has the encrypted bytes and the key the mission works out', () => {
    const o = vaToOffset(exe, 0x1400013f5)
    expect(o).toBe(0x7f5)
    expect(new DataView(exe.buffer).getUint16(new DataView(exe.buffer).getUint32(0x3c, true) + 24 + 70, true) & 0x40).toBe(0) // no ASLR: fixed addresses
    expect([exe[o], exe[o + 1]]).toEqual([0xd8, 0xdf])
    expect([0xd8 ^ 0x74, 0xdf ^ 0x64]).toEqual([0xac, 0xbb])
    expect([0x90 ^ 0xac, 0x90 ^ 0xbb]).toEqual([0x3c, 0x2b])
    expect([0xeb ^ 0xac, 0x00 ^ 0xbb]).toEqual([0x47, 0xbb])
    expect(answers(s07)).toEqual(['AC', 'BB', '3C 2B', '47 BB'])
    const stub = vaToOffset(exe, 0x140019622)
    expect([...exe.slice(stub, stub + 3)]).toEqual([0x48, 0xff, 0xe1])
  })
  it('prints the Python loader that was run', () => {
    const py = readFileSync('targets/tools/pyloader.py', 'utf8').trim()
    expect((s07.steps as { body?: string }[]).some((s) => s.body?.includes(py))).toBe(true)
    expect(bodies(s07)).not.toMatch(/10 seconds|ten seconds/)
  })
  it('accepts every loader.ini the proof ran', () => {
    expect(checkRegcleanLoader(ini('1400013F5', '74 64', '90 90'))).toBeNull()
    expect(checkRegcleanLoader(ini('1400013F5', '74 64', '74 00'))).toBeNull()
    expect(checkRegcleanLoader(ini('0x1400013F5', '74 64', 'eb 00'))).toBeNull()
    expect(checkRegcleanLoader(ini('140001490', '55 56 57 48 83 ec', 'B8 01 00 00 00 C3'))).toBeNull()
    expect(checkRegcleanLoader(ini('140001490', '55 56 57', 'B0 01 C3'))).toBeNull()
    expect(checkRegcleanLoader(ini('1400013F5', '74 64', '90 90', 'Hold=140019622\nHoldBytes=48 FF E1\n'))).toBeNull()
    expect(checkRegcleanLoader(text('; mine\r\n[loader]\r\ntarget = RegClean64.exe\r\naddress1 = 1400013f5\r\nexpect1 = 7464\r\npatch1 = 9090\r\n'))).toBeNull()
  })
  it('explains a loader.ini that would not work', () => {
    expect(checkRegcleanLoader(ini('1400013F5', '74 65', '90 90'))).toMatch(/five seconds and give up/) // the loader said so after 5.1 s
    expect(checkRegcleanLoader(ini('1400013F5', '74 64', '90'))).toMatch(/same number of bytes/) // the loader's own message
    expect(checkRegcleanLoader(ini('1400013F5', 'D8 DF', '90 90'))).toMatch(/still encrypted/)
    expect(checkRegcleanLoader(ini('1400013F5', '74 64', '75 64'))).toMatch(/turned around/)
    expect(checkRegcleanLoader(ini('1400013F5', '74 64', 'EB 64'))).toMatch(/never jump/)
    expect(checkRegcleanLoader(ini('1400013E1', '48 89 f1', '48 89 f1'))).toMatch(/do not touch/)
    expect(checkRegcleanLoader(ini('140005000', '00', '90'))).toMatch(/only know the code/)
    expect(checkRegcleanLoader(ini('7FF600001000', '00', '90'))).toMatch(/not in the program/)
    expect(checkRegcleanLoader(text('[Loader]\nTarget=notepad.exe\nAddress1=1400013F5\nExpect1=74 64\nPatch1=90 90\n'))).toMatch(/Target=/)
    expect(checkRegcleanLoader(text('Target=regclean64.exe\n'))).toMatch(/no `\[Loader\]` section/)
    expect(checkRegcleanLoader(ini('1400013F5', '74 64', '90 90', 'Hold=140019000\nHoldBytes=55 41\n'))).toMatch(/Hold=140019622/)
  })
  it('accepts a file patched with encrypted bytes, and explains the lucky one', () => {
    expect(checkRegcleanLoader(put(exe, 0x1400013f5, '3c2b'))).toBeNull() // memory had 90 90, junk serial accepted
    expect(checkRegcleanLoader(put(exe, 0x1400013f5, '47bb'))).toBeNull() // EB 00
    expect(checkRegcleanLoader(put(exe, 0x140001490, '79d1dfeefdcf'))).toBeNull() // mov eax, 1 / ret
    expect(checkRegcleanLoader(put(exe, 0x1400013f5, '9090'))).toMatch(/by luck/) // memory had 3C 2B, and it registered
    expect(checkRegcleanLoader(put(exe, 0x1400013f5, 'eb00'))).toMatch(/holds `47 BB`/) // Register did nothing
    expect(checkRegcleanLoader(exe)).toMatch(/as it came/)
    expect(checkRegcleanLoader(load('importme64.exe'))).toMatch(/not regclean64/)
  })
})

import { checkRankspyKill, peImports } from '@/lib/checks'
import { s08 } from '@/content/missions/s08'

describe('s08 Phone home (rankspy64.exe)', () => {
  const exe = load('rankspy64.exe')
  const dump = new Uint8Array(readFileSync('tests/fixtures/rankspy/rankspy64_dump_SCY.exe')) // written by Scylla in the VM; it runs
  const ini = (more: string, p = '90 90', e = '75 0C') => text(`[Loader]\nTarget=rankspy64.exe\n${more}Address1=1400012C6\nExpect1=${e}\nPatch1=${p}\n`)
  const HOLD = 'Hold=140019622\nHoldBytes=48 FF E1\n'
  const hexAt = (f: Uint8Array, va: number, n: number) => [...f.slice(vaToOffset(f, va), vaToOffset(f, va) + n)].map((b) => b.toString(16).padStart(2, '0')).join(' ')
  it('has the code the mission prints, in the unpacked dump', () => {
    expect(hexAt(dump, 0x1400015a8, 4)).toBe('66 b9 18 3b') // mov cx, 3B18
    expect(0x3b18).toBe(15128)
    expect(hexAt(dump, 0x1400015b9, 5)).toBe('b9 01 00 00 7f') // mov ecx, 7F000001
    expect(hexAt(dump, 0x140001676, 7)).toBe('80 bd e0 01 00 00 4f') // cmp byte [reply], 'O'
    expect(hexAt(dump, 0x140001688, 7)).toBe('80 bd e1 01 00 00 4b') // cmp byte [reply+1], 'K'
    expect(0x140001695 + 7 + 0x13a18).toBe(0x1400150b4)
    expect(hexAt(dump, 0x1400013ae, 6)).toBe('0f 84 8a 00 00 00')
    expect(hexAt(dump, 0x140001408, 6)).toBe('0f 85 c7 00 00 00')
    expect(hexAt(dump, 0x1400012c6, 2)).toBe('75 0c')
    expect(hexAt(dump, 0x1400012cf, 5)).toBe('e8 1c 02 00 00') // call 1400014F0
    expect(hexAt(exe, 0x140019622, 3)).toBe('48 ff e1')
    expect(String.fromCharCode(0x4f, 0x4b)).toBe('OK')
    const imp = peImports(dump)!
    expect(imp.reduce((n, d) => n + d.names.length, 0)).toBe(66)
    expect(imp.some((d) => d.dll === 'ws2_32.dll' && d.names.includes('connect') && d.names.includes('recv'))).toBe(true)
    expect(vaToOffset(exe, 0x1400012c6)).toBe(0x6c6)
  })
  it('works out the encrypted kill patch the way the mission does', () => {
    const o = vaToOffset(exe, 0x1400012c6)
    const key = [exe[o] ^ 0x75, exe[o + 1] ^ 0x0c]
    expect([0x90 ^ key[0], 0x90 ^ key[1]]).toEqual([0x7b, 0x6a]) // the proof wrote 7B 6A: licensed at start, server never asked
    const h = (n: number) => n.toString(16).toUpperCase().padStart(2, '0')
    expect(answers(s08)).toEqual(['15128', '127.0.0.1', 'OK', h(exe[o]) + ' ' + h(exe[o + 1]), h(key[0]) + ' ' + h(key[1]), '7B 6A'])
  })
  it('prints the fake server that was run', () => {
    const py = readFileSync('targets/tools/fake_license_server.py', 'utf8').trim()
    expect((s08.steps as { body?: string }[]).some((s) => s.body?.includes(py))).toBe(true)
  })
  it('accepts the kill in all three forms the proof ran', () => {
    expect(checkRankspyKill(put(dump, 0x1400012c6, '9090'))).toBeNull()
    expect(checkRankspyKill(put(dump, 0x1400012c6, 'eb00'))).toBeNull()
    expect(checkRankspyKill(put(exe, 0x1400012c6, '7b6a'))).toBeNull()
    expect(checkRankspyKill(ini(HOLD))).toBeNull()
  })
  it('explains everything short of the kill', () => {
    expect(checkRankspyKill(ini(''))).toMatch(/five times “Not licensed”/) // 5 of 5 starts too late
    expect(checkRankspyKill(ini(HOLD, '90 90', '75 0D'))).toMatch(/gives up/)
    expect(checkRankspyKill(ini('Hold=140019000\nHoldBytes=55 41\n'))).toMatch(/140019622/)
    expect(checkRankspyKill(text('[Loader]\nTarget=rankspy64.exe\nAddress1=1400013AE\nExpect1=0F 84\nPatch1=90 E9\n'))).toMatch(/does not patch that address/)
    expect(checkRankspyKill(exe)).toMatch(/as it came/)
    expect(checkRankspyKill(dump)).toMatch(/not patched yet/)
    expect(checkRankspyKill(put(exe, 0x1400012c6, '9090'))).toMatch(/decrypt to `90 90`/)
    expect(checkRankspyKill(put(dump, 0x1400013ae, 'e98b00000090'))).toMatch(/first half of the bypass/) // licensed, rankings refused
    expect(checkRankspyKill(put(put(dump, 0x1400013ae, 'e98b00000090'), 0x140001408, 'e9c800000090'))).toMatch(/still calls the server/) // asked once
    expect(checkRankspyKill(put(dump, 0x140001550, 'b802000000c3'))).toMatch(/1400150B4/) // licensed, rankings refused
    expect(checkRankspyKill(load('regclean64.exe'))).toMatch(/not rankspy64/)
  })
})

import { checkSpyguard, crc32 } from '@/lib/checks'
import { s09 } from '@/content/missions/s09'

describe('s09 It checks itself (spyguard64.exe)', () => {
  const exe = load('spyguard64.exe')
  const fx = (n: string) => new Uint8Array(readFileSync(`tests/fixtures/spyguard/${n}`))
  const many = (f: Uint8Array, ...ps: [number, string][]) => ps.reduce((g, [va, h]) => put(g, va, h), f)
  const FPU: [number, string][] = [[0x140001049, 'ddd9'], [0x140001079, 'ddd9']]
  const NAG: [number, string] = [0x14000118f, 'eb2f']
  const CRC: [number, string] = [0x1400014cc, '9090']
  const SUM: [number, string] = [0x1400016f7, 'eb62']
  const hexAt = (f: Uint8Array, va: number, n: number) => [...f.slice(vaToOffset(f, va), vaToOffset(f, va) + n)].map((b) => b.toString(16).padStart(2, '0')).join(' ')
  const dv = new DataView(exe.buffer)
  it('has the seal and the bytes the mission quotes', () => {
    expect(exe.length).toBe(82944)
    expect(String.fromCharCode(...exe.slice(0x13408, 0x13410))).toBe('LENACRC1')
    expect(vaToOffset(exe, 0x140015010)).toBe(0x13410)
    expect(dv.getUint32(0x13410, true)).toBe(0x7f99c1d2)
    expect(dv.getUint32(0x13414, true)).toBe(0x005a8e1f)
    expect(crc32(exe, 0x13410)).toBe(0x7f99c1d2)
    expect(exe.slice(0x400, 0x400 + 0xe000).reduce((a, b) => a + b, 0)).toBe(0x005a8e1f)
    for (const [va, h] of [[0x140001049, 'de e1'], [0x140001079, 'de e1'], [0x14000118f, '75 2f'], [0x1400014cc, '75 1f'], [0x1400016f7, '75 62'], [0x140002470, '55 48 89 e5 48']] as [number, string][]) expect(hexAt(exe, va, (h.length + 1) / 3)).toBe(h)
    expect(hexAt(exe, 0x140001054, 7)).toBe('c3 66 2e 0f 1f 84 00') // ret, then padding: 140001059 is the 84
    expect(hexAt(exe, 0x14000225b, 2)).toBe('ff 15') // call [IsDebuggerPresent]
    expect(hexAt(exe, 0x140002270, 5)).toBe('b9 64 00 00 00') // Sleep(100)...
  })
  it('does the sums the mission asks for', () => {
    const delta = 0xdd - 0xde + (0xd9 - 0xe1) + (0xdd - 0xde) + (0xd9 - 0xe1) + (0xeb - 0x75)
    expect(delta).toBe(100)
    expect(answers(s09)).toEqual(['12', '19', '-9', '118', '100', '20'])
    expect(0x84 - 100).toBe(0x20)
  })
  it('prints the two tools that were run', () => {
    for (const t of ['spyguard_reseal.py', 'crcforge.py']) {
      const py = readFileSync(`targets/tools/${t}`, 'utf8').trim()
      expect((s09.steps as { body?: string }[]).some((s) => s.body?.includes(py)), t).toBe(true)
    }
  })
  it('accepts the four ways the proof ran', () => {
    expect(checkSpyguard(many(exe, ...FPU, NAG, CRC, SUM))).toBeNull() // five patches
    expect(checkSpyguard(fx('spyguard64_resealed.exe'))).toBeNull() // three patches + new seal
    expect(checkSpyguard(fx('spyguard64_forged.exe'))).toBeNull() // three patches, one balancing byte, four forged bytes
    expect(checkSpyguard(text('[Loader]\nTarget=spyguard64.exe\nHold=140002470\nHoldBytes=55 48 89 E5 48\nAddress1=140001049\nExpect1=DE E1\nPatch1=DD D9\nAddress2=140001079\nExpect2=DE E1\nPatch2=DD D9\nAddress3=14000118F\nExpect3=75 2F\nPatch3=EB 2F\n'))).toBeNull()
    expect(checkSpyguard(many(exe, [0x140001049, 'dec1'], [0x140001079, 'dec1'], NAG, CRC, SUM))).toBeNull() // faddp: 19 days with 5 used
  })
  it('describes each layer the way the real program showed it', () => {
    expect(checkSpyguard(exe)).toMatch(/still counts down/)
    expect(checkSpyguard(many(exe, FPU[0], CRC, SUM))).toMatch(/Error 0x2A/)
    expect(checkSpyguard(many(exe, ...FPU, CRC, SUM))).toMatch(/nag still comes up/)
    expect(checkSpyguard(many(exe, ...FPU, NAG))).toMatch(/Error 0x1F/)
    expect(checkSpyguard(many(exe, ...FPU, NAG, CRC))).toMatch(/buttons go grey/)
    expect(checkSpyguard(many(exe, ...FPU, NAG, [0x140001059, '20']))).toMatch(/Error 0x1F/) // sum balanced, CRC wrong
    expect(checkSpyguard(text('[Loader]\nTarget=spyguard64.exe\nAddress1=140001049\nExpect1=DE E1\nPatch1=DD D9\nAddress2=14000118F\nExpect2=75 2F\nPatch2=EB 2F\n'))).toMatch(/Error 0x2A/)
    expect(checkSpyguard(text('[Loader]\nTarget=spyguard64.exe\nAddress1=140001049\nExpect1=DE E0\nPatch1=DD D9\n'))).toMatch(/give up after five seconds/)
    expect(checkSpyguard(load('rankspy64.exe'))).toMatch(/not spyguard64/)
  })
})

import { bsCl, bsDecrypt, bsLoop1, buttonsmithKey, checkButtonsmith } from '@/lib/checks'
import { s10 } from '@/content/missions/s10'

describe('s10 Polymorphic (buttonsmith64.exe)', () => {
  const exe = load('buttonsmith64.exe')
  const fx = (n: string) => new Uint8Array(readFileSync(`tests/fixtures/buttonsmith/${n}`))
  const hexOf = (a: number[]) => a.map((b) => b.toString(16).padStart(2, '0')).join(' ')
  const enc = (va: number, plain: string) => (plain.match(/../g) ?? []).map((h, i) => Array.from({ length: 256 }, (_, x) => x).find((x) => bsLoop1(x, bsCl(va + i)) === parseInt(h, 16))!)
  const withBytes = (f: Uint8Array, va: number, bytes: number[]) => { const g = f.slice(); g.set(bytes, 0x12c00 + va - 0x140019000); return g }
  const INLINE = 'c6058b81feff01c605dd7ffeffebe9a587feff'
  it('reads the loop the mission shows out of the real file', () => {
    expect(exe.length).toBe(82436)
    expect(hexOf([...exe.slice(0x12c00, 0x12c2b)])).toBe('fc 48 8d 35 23 00 00 00 48 89 f7 b9 81 15 00 00 ac 34 c1 90 2c c0 f9 34 de 2c 4a f5 30 c8 f8 c0 c0 03 c0 c8 01 f5 f6 d0 aa e2 e5')
    expect(hexOf(bsDecrypt(exe, 0x14001902b, 13))).toBe('48 83 ec 28 e8 bc 00 00 00 48 83 c4 28') // what the VM read after loop 1
    expect(hexOf(bsDecrypt(exe, 0x140019038, 11))).toBe('48 8d 35 21 00 00 00 48 89 f7 b9')
    expect(hexOf(bsDecrypt(exe, 0x140019706, 9))).toBe('83 fa ff 0f 84 c9 00 00 00') // cmp edx, -1 / je
  })
  it('encrypts the way the VM run did', () => {
    expect(hexOf(enc(0x140019038, INLINE)).toUpperCase()).toBe('DB 48 E6 67 A5 E6 44 B2 43 72 CB AC ED F3 72 62 1B B2 F3')
    expect(hexOf(enc(0x140019709, '90e9c9000000')).toUpperCase()).toBe('1D AE A9 F6 F5 F4')
    expect(bsCl(0x140019038)).toBe(0x74)
    expect(answers(s10)).toEqual(['74', '39', '72', '4e', 'db'])
  })
  it('prints the tool that was run, and real keys', () => {
    const py = readFileSync('targets/tools/buttonsmith_inline.py', 'utf8').trim()
    expect((s10.steps as { body?: string }[]).some((s) => s.body?.includes(py))).toBe(true)
    expect(buttonsmithKey('Lena')).toBe('BS64-55277257-76A1')
    expect(buttonsmithKey('kestrel')).toBe('BS64-E76DAB91-1389')
    expect(buttonsmithKey('mov_eax')).toBe('BS64-52BA282C-159C')
    expect(buttonsmithKey('patchwork')).toBe('BS64-23254364-FEA4')
  })
  it('accepts what ran registered in the VM', () => {
    expect(checkButtonsmith(fx('buttonsmith64_inline.exe'))).toBeNull() // inline + new CRC
    expect(checkButtonsmith(fx('buttonsmith64_inline25.exe'))).toBeNull() // inline + CRC jump
    expect(checkButtonsmith(text('[Key]\nName=Lena\nCode=BS64-55277257-76A1\n'))).toBeNull()
  })
  it('names what goes wrong the way the program showed it', () => {
    expect(checkButtonsmith(exe)).toMatch(/second loop is still there/)
    expect(checkButtonsmith(withBytes(exe, 0x140019038, enc(0x140019038, INLINE)))).toMatch(/Protection error/)
    expect(checkButtonsmith(withBytes(exe, 0x140019038, (INLINE.match(/../g) ?? []).map((h) => parseInt(h, 16))))).toMatch(/plain opcodes/)
    expect(checkButtonsmith(withBytes(exe, 0x140019038, enc(0x140019038, 'c6058b81feff01e9ac87feff')))).toMatch(/double check/)
    expect(checkButtonsmith(withBytes(exe, 0x140019038, enc(0x140019038, 'c6058b81feff01c605dd7ffeffebe9a687feff')))).toMatch(/jumps to 1400017F1/)
    expect(checkButtonsmith(withBytes(exe, 0x1400190a6, [0, 0, 0, 0, 0]))).toMatch(/decrypted twice/)
    expect(checkButtonsmith(text('[Key]\nName=Lena\nCode=BS64-55277257-0000\n'))).toMatch(/without a word/)
    expect(checkButtonsmith(text('[Key]\nName=Lena\nCode=BS64-00000000-76A1\n'))).toMatch(/stays a trial/)
    expect(checkButtonsmith(load('spyguard64.exe'))).toMatch(/not buttonsmith64/)
  })
})
