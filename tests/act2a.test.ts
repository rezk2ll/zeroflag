// Act 2, the unpacking chain (s03 to s06). The dumps in tests/fixtures/unpack were written by x64dbg's Scylla in the lab VM
// (targets/solutions/test_unpack.py), and each one was started there: the comments say what it did.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { s03 } from '@/content/missions/s03'
import { s04 } from '@/content/missions/s04'
import { s05 } from '@/content/missions/s05'
import { s06 } from '@/content/missions/s06'
import { checkImportDump, checkRedirectDump, checkStolenDump, checkUnpackDump, peImports, vaToOffset } from '@/lib/checks'

const load = (n: string) => new Uint8Array(readFileSync(`public/bin/${n}`))
const fx = (n: string) => new Uint8Array(readFileSync(`tests/fixtures/unpack/${n}`))
const put = (f: Uint8Array, va: number, hex: string) => {
  const g = f.slice()
  const o = vaToOffset(g, va)
  hex.match(/../g)!.forEach((h, i) => (g[o + i] = parseInt(h, 16)))
  return g
}
const hex = (f: Uint8Array, va: number, n: number) => [...f.slice(vaToOffset(f, va), vaToOffset(f, va) + n)].map((b) => b.toString(16).padStart(2, '0')).join(' ')
const dv = (f: Uint8Array) => new DataView(f.buffer, f.byteOffset, f.byteLength)
const pe = (f: Uint8Array) => dv(f).getUint32(0x3c, true)
const setEntry = (f: Uint8Array, rva: number) => {
  const g = f.slice()
  dv(g).setUint32(pe(g) + 40, rva, true)
  return g
}
const count = (f: Uint8Array) => peImports(f)!.reduce((a, d) => a + d.names.length, 0)

describe('s03 Find the OEP (unpackme64.exe)', () => {
  const exe = load('unpackme64.exe')
  it('has the stub the mission prints', () => {
    expect(dv(exe).getUint32(pe(exe) + 40, true)).toBe(0x18000)
    expect(hex(exe, 0x140018000, 0x26)).toBe('9c 50 51 56 48 8d 35 f5 8f fe ff b9 f0 05 00 00 b0 4c 30 06 04 15 48 ff c6 ff c9 75 f5 5e 59 58 9d e9 7a 91 fe ff')
    expect(0x140018021 + 5 + (0xfffe917a | 0)).toBe(0x1400011a0)
    expect(0x14001800b + (0xfffe8ff5 | 0)).toBe(0x140001000)
    // the header still names the import table and the IAT: this packer leaves them alone
    expect([dv(exe).getUint32(pe(exe) + 24 + 120, true), dv(exe).getUint32(pe(exe) + 24 + 208, true), dv(exe).getUint32(pe(exe) + 24 + 212, true)]).toEqual([0x11a48, 0x11cc0, 0x1c0])
    expect(count(exe)).toBe(48)
  })
  it('decrypts by hand to the same code Scylla dumped', () => {
    const g = exe.slice()
    const o = vaToOffset(g, 0x140001000)
    let k = 0x4c
    for (let i = 0; i < 0x5f0; i++, k = (k + 0x15) & 255) g[o + i] ^= k
    const dump = fx('unpackme64_dump.exe')
    expect([...g.slice(o, o + 0x5f0)]).toEqual([...dump.slice(o, o + 0x5f0)])
    expect(hex(g, 0x1400011a0, 4)).toBe('55 48 89 e5')
    expect(checkUnpackDump(setEntry(g, 0x11a0))).toBeNull() // the static unpack: ran in the VM
    expect(checkUnpackDump(g)).toMatch(/still the stub/)
    expect(checkUnpackDump(setEntry(g, 0x1000))).toMatch(/OEP is where/)
  })
  it('judges the real Scylla files the way they behaved', () => {
    expect(checkUnpackDump(fx('unpackme64_dump.exe'))).toBeNull() // Dump alone: runs
    expect(checkUnpackDump(fx('unpackme64_dump_SCY.exe'))).toBeNull() // Dump + Fix Dump with the header's IAT range: runs
    expect(checkUnpackDump(fx('unpackme64_dump_SCY_wide.exe'))).toMatch(/DLL called `\?`/) // autosearch range as it came: does not start
    expect(checkUnpackDump(exe)).toMatch(/as it came/)
    expect(checkUnpackDump(setEntry(exe, 0x11a0))).toMatch(/without dumping/)
    expect(checkUnpackDump(load('importme64.exe'))).toMatch(/not unpackme64/)
  })
})

describe('s04 Rebuild the imports (importme64.exe)', () => {
  const exe = load('importme64.exe')
  it('has no imports in the file', () => {
    expect(peImports(exe)).toBeNull()
    expect(dv(exe).getUint32(pe(exe) + 24 + 208, true)).toBe(0)
    expect(hex(exe, 0x140011cf0, 16)).toBe(Array(16).fill('00').join(' '))
    expect(hex(exe, 0x140018000, 12)).toBe('55 41 57 41 56 41 55 41 54 56 57 53')
    expect(vaToOffset(exe, 0x140011cf0)).toBe(0x10ef0)
    // the TLS callback list: the first entry is wiped, in the file and in the dump
    expect(hex(exe, 0x140011a20, 16)).toBe('00 00 00 00 00 00 00 00 10 17 00 40 01 00 00 00')
    expect(hex(fx('importme64_dump_SCY.exe'), 0x140011a20, 16)).toBe('00 00 00 00 00 00 00 00 10 17 00 40 01 00 00 00')
  })
  it('judges the real Scylla files the way they behaved', () => {
    const good = fx('importme64_dump_SCY.exe')
    expect(checkImportDump(good)).toBeNull() // runs
    expect(count(good)).toBe(52)
    expect(peImports(good)!.map((d) => d.dll).filter((d, i, a) => a.indexOf(d) === i).sort()).toEqual(['kernel32.dll', 'ucrtbase.dll', 'user32.dll'])
    expect(checkImportDump(fx('importme64_dump.exe'))).toMatch(/without \*\*Fix Dump\*\*/) // does not run
    expect(checkImportDump(fx('importme64_dump_SCY_wide.exe'))).toMatch(/DLL called `\?`/) // does not run
    expect(checkImportDump(exe)).toMatch(/as it came/)
    expect(checkImportDump(fx('redirectme64_dump_SCY.exe'))).toMatch(/sisters/)
    expect(checkImportDump(load('unpackme64.exe'))).toMatch(/not importme64/)
  })
})

describe('s05 Redirected (redirectme64.exe)', () => {
  const exe = load('redirectme64.exe')
  it('has the magic jump the mission names', () => {
    expect(hex(exe, 0x140018570, 4)).toBe('49 89 04 16')
    expect(hex(exe, 0x14001857e, 2)).toBe('74 c0')
    expect(hex(exe, 0x140018589, 2)).toBe('74 b8')
    expect(hex(exe, 0x14001858b, 4)).toBe('48 89 34 11')
  })
  it('judges the real Scylla files the way they behaved', () => {
    expect(checkRedirectDump(fx('redirectme64_dump_SCY.exe'))).toBeNull() // magic jump patched in memory, then dumped: runs
    expect(checkRedirectDump(fx('redirectme64_dump_SCY_bad.exe'))).toMatch(/26 slots point into memory/) // dumped with the redirects: does not run
    expect(checkRedirectDump(exe)).toMatch(/as it came/)
    expect(checkRedirectDump(put(exe, 0x14001857e, 'eb'))).toMatch(/Good first half/)
    expect(checkRedirectDump(fx('importme64_dump_SCY.exe'))).toMatch(/sisters/)
  })
})

describe('s06 Stolen bytes (stolenme64.exe)', () => {
  const exe = load('stolenme64.exe')
  it('has the gap and the stolen copy', () => {
    expect(hex(exe, 0x140019310, 16)).toBe('55 48 89 e5 48 8b 05 65 4d ff ff e9 2b 7f fe ff')
    expect(0x14001931b + (0xffff4d65 | 0)).toBe(0x14000e080)
    expect(0x140019320 + (0xfffe7f2b | 0)).toBe(0x14000124b)
    expect(0x14000e080 - 0x14000124b).toBe(0xce35)
  })
  it('judges the real Scylla files the way they behaved', () => {
    const good = fx('stolenme64_dump_SCY.exe')
    expect(checkStolenDump(good)).toBeNull() // runs
    expect(hex(good, 0x140001240, 11)).toBe('55 48 89 e5 48 8b 05 35 ce 00 00')
    expect(checkStolenDump(fx('stolenme64_dump_SCY_gap.exe'))).toMatch(/behind the gap/) // does not run
    expect(checkStolenDump(fx('stolenme64_dump_SCY_dirty.exe'))).toMatch(/needs `.lena` for ever/) // runs, but dirty
    expect(checkStolenDump(put(good, 0x140001247, '654dffff'))).toMatch(/copied the bytes from `.lena`/) // does not run
    expect(checkStolenDump(put(good, 0x140001240, '00'.repeat(11)))).toMatch(/still zero/)
    expect(checkStolenDump(put(good, 0x140001240, '90'))).toMatch(/push rbp/)
    expect(checkStolenDump(exe)).toMatch(/as it came/)
    expect(checkStolenDump(fx('importme64_dump_SCY.exe'))).toMatch(/sisters/)
  })
})

describe('the numbers the four missions ask for', () => {
  const answers = (m: { steps?: unknown[] }) => (m.steps as { kind: string; rounds?: { answer: string }[] }[]).filter((s) => s.kind === 'hex').flatMap((s) => s.rounds!.map((r) => r.answer))
  it('are the sums done again here', () => {
    const h = (n: number) => n.toString(16).toUpperCase()
    expect(answers(s03)).toEqual([h(0x19 ^ 0x4c), h(0x4c + 0x15), h(0x20 ^ 0x61), h(0x140001000 + 0x5f0)])
    expect(answers(s04)).toEqual([h(0x140011cf0), h(0x140011cf0 + 0x1e0), h(0x1e0), String(0x1e0 / 8), String(0x1e0 / 8 - 52), h(0x140011cf0 + 8)])
    expect(answers(s05)).toEqual(['7FF9DE98CD20', '7', h(0x190000 + 2 * 0x20)])
    expect(answers(s06)).toEqual([h(0x140001244 + 7), h(0x14000e080 - 0x14000124b), '48 8B 05 35 CE 00 00', h(0x140019320 - 0x180d5)])
    expect(hex(load('unpackme64.exe'), 0x140001000, 3)).toBe('19 20 20')
  })
})
