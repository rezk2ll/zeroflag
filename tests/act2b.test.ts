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
