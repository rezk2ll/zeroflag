// Act 5: the capstone and the other jobs. What the missions quote from a tool must be that tool's real output.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { GLASSHOUSE_PHRASE, checkGlasshouseDump, checkProtected } from '@/lib/checks'
import { h01 } from '@/content/missions/h01'
import { h02 } from '@/content/missions/h02'

type Step = { kind: string; body?: string; rounds?: { answer: string }[] }
const answers = (m: { steps: unknown[] }) => (m.steps as Step[]).filter((s) => s.kind === 'hex').flatMap((s) => s.rounds!.map((r) => r.answer))
const fixture = (n: string) => readFileSync(`tests/fixtures/${n}`, 'utf8').replace(/\r/g, '')
const text = (n: string) => readFileSync(n, 'utf8').replace(/\r/g, '')
const bodyOf = (m: { steps: unknown[] }) => (m.steps as Step[]).map((s) => s.body ?? '').join('\n')
/** every line of the fenced blocks with this language tag ('' = no tag), trimmed */
const quoted = (m: { steps: unknown[] }, lang: string) => {
  const out: string[] = []
  for (const s of m.steps as Step[]) {
    let open: string | null = null
    for (const line of (s.body ?? '').split('\n')) {
      if (line.startsWith('```')) open = open === null ? line.slice(3).trim() : null
      else if (open === lang && line.trim()) out.push(line.trim())
    }
  }
  return out
}
const hexOf = (f: Uint8Array, off: number, n: number) => [...f.slice(off, off + n)].map((b) => b.toString(16).padStart(2, '0')).join(' ')

describe('h01 Operation Glasshouse (glasshouse64.exe)', () => {
  const exe = new Uint8Array(readFileSync('public/bin/glasshouse64.exe'))
  const dump = new Uint8Array(readFileSync('tests/fixtures/glasshouse/dump.bin'))
  const runs = fixture('glasshouse/runs.txt').split('\n').map((l) => l.trim())
  const body = bodyOf(h01)
  it('prints the three tools that ran, and serves the same files', () => {
    for (const f of ['glasshouse_dump.js', 'glasshouse_map.py', 'glasshouse_emu.py']) {
      expect(body, f).toContain(text(`targets/tools/${f}`))
      expect(text(`public/bin/${f}`)).toBe(text(`targets/tools/${f}`))
    }
    for (const f of ['glasshouse64.exe', 'glasshouse.lic', 'press_box.txt', ...h01.extras!]) expect(readFileSync(`public/bin/${f}`).length).toBeGreaterThan(0)
  })
  it('quotes only output the proof run really gave, and the sheet as served', () => {
    const sheet = text('public/bin/press_box.txt').split('\n').map((l) => l.trim())
    const q = quoted(h01, '')
    expect(q.length).toBeGreaterThan(60)
    for (const l of q) expect(runs.includes(l) || sheet.includes(l), l).toBe(true)
  })
  it('is packed on disk and unpacked in the dump', () => {
    expect(exe.length).toBe(89600)
    expect(dump.length).toBe(0x1d000)
    // the packer's rolling XOR (key 51h, step 0Fh) over the code section, undone, is the code in the dump
    let k = 0x51
    let same = 0
    for (let i = 0; i < 0xf000; i++) {
      if ((exe[0x400 + i] ^ k) === dump[0x1000 + i]) same++
      k = (k + 0x0f) & 0xff
    }
    expect(same).toBe(0xf000)
    expect(hexOf(exe, 0x400 + 0x1290, 4)).not.toBe(hexOf(dump, 0x2290, 4))
    expect(hexOf(dump, 0x272d, 2)).toBe('0f a2') // the late CPUID in the vault function
    expect(hexOf(dump, 0x271a, 12)).toBe('44 69 04 25 60 02 fe 7f b1 79 37 9e') // imul r8d, [7FFE0260], 9E3779B1
  })
  it('accepts the dump and names what is wrong with other files', () => {
    expect(checkGlasshouseDump(dump)).toBeNull()
    expect(checkGlasshouseDump(exe)).toContain('packed file')
    expect(checkGlasshouseDump(dump.slice(0, 500))).toContain('118784')
    const early = dump.slice()
    for (let i = 0x1000; i < 0x10000; i++) early[i] ^= 0x33
    expect(checkGlasshouseDump(early)).toContain('not decrypted')
    const noiat = dump.slice()
    noiat.fill(0, 0x15098, 0x150a0)
    expect(checkGlasshouseDump(noiat)).toContain('import slots')
  })
  it('asks for what the runs show', () => {
    const line = (start: string) => runs.find((l) => l.startsWith(start))!
    expect(line('vault phrase:')).toBe(`vault phrase: ${GLASSHOUSE_PHRASE}`)
    expect(runs).toContain(`Vault phrase: ${GLASSHOUSE_PHRASE}`) // the real program, licensed for the VM, played to the end
    expect(line('room 5')).toBe('room 5  0AABD94  13 lights')
    expect(runs).toContain('140002790   1262 bytes  uses 65537, the RSA exponent')
    expect(runs).toContain('1400150A0  KERNEL32.DLL!GetVolumeInformationA')
    expect(runs).toContain('50 functions in the exception table')
    expect(answers(h01)).toEqual(['140002790', '140002640', '1400150a0', '50', '13', '61a55e5d', GLASSHOUSE_PHRASE.toLowerCase()])
    // the three wrong phrases differ from the right one and from each other
    const phrases = runs.filter((l) => l.startsWith('vault phrase:'))
    expect(phrases.length).toBe(4)
    expect(new Set(phrases).size).toBe(4)
  })
})

describe('h02 Write the protector (greets64.exe)', () => {
  const exe = new Uint8Array(readFileSync('public/bin/greets64.exe'))
  const prot = new Uint8Array(readFileSync('tests/fixtures/protector/protected.exe'))
  const runs = fixture('protector/runs.txt').split('\n').map((l) => l.trim())
  const body = bodyOf(h02)
  const find = (f: Uint8Array, s: string) => Buffer.from(f).indexOf(s)
  /** what protector.py does, to make other keys without leaving the test */
  const protect = (key: number, step: number) => {
    const f = prot.slice()
    for (let i = 0; i < 0xcb16; i++) f[0x400 + i] = exe[0x400 + i] ^ ((key + i * step) & 0xff)
    f[0x11e00 + 13] = key
    f[0x11e00 + 17] = step
    return f
  }
  it('prints the skeleton and the attack that ran, and serves the same files', () => {
    for (const f of ['protector_skeleton.py', 'crew_attack.py']) {
      expect(body, f).toContain(text(`targets/tools/${f}`))
      expect(text(`public/bin/${f}`)).toBe(text(`targets/tools/${f}`))
    }
    // the skeleton is the finished protector with four holes: every line outside the TODO blocks is in both
    const full = text('targets/tools/protector.py').split('\n')
    const skel = text('targets/tools/protector_skeleton.py').split('\n')
    const missing = skel.filter((l) => !full.includes(l))
    expect(missing.length).toBeLessThan(16)
    expect(missing.filter((l) => l.includes('TODO') || l.startsWith('#')).length).toBe(missing.length)
  })
  it('quotes only output the proof run really gave', () => {
    const q = quoted(h02, '').filter((l) => !/^(48|B9|B0|30|04|FF|75|E9) /i.test(l))
    expect(q.length).toBeGreaterThan(20)
    for (const l of q) expect(runs.includes(l), l).toBe(true)
  })
  it('has the bytes and numbers it talks about', () => {
    expect(hexOf(exe, 0x48e, 10)).toBe('48 b9 30 46 46 42 59 31 2d 4b')
    expect(exe.length).toBe(73216)
    expect(find(exe, '0FFBY1-K')).toBe(0x490)
    expect(find(prot, '0FFBY1-K')).toBe(-1)
    expect(find(prot, 'greets fly')).toBe(find(exe, 'greets fly'))
    expect(find(exe, 'greets fly')).toBeGreaterThan(0xd000) // in .rdata
    const dv = new DataView(exe.buffer, exe.byteOffset)
    expect(dv.getUint32(0x78 + 24 + 16, true)).toBe(0x1480) // entry point
    expect([8, 12, 20, 36].map((o) => dv.getUint32(0x78 + 24 + 240 + o, true))).toEqual([0xcb16, 0x1000, 0x400, 0x60000020])
    expect(dv.getUint16(0x78 + 6, true)).toBe(7)
    expect(dv.getUint16(0x78 + 24 + 70, true) & 0x40).toBe(0) // DYNAMIC_BASE off
    expect(dv.getUint32(0x78 + 24 + 112 + 9 * 8, true)).toBeGreaterThan(0) // a TLS directory
    expect(hexOf(exe, 0x10a60, 24)).toBe('00 15 00 40 01 00 00 00 80 15 00 40 01 00 00 00 00 00 00 00 00 00 00 00') // the two callbacks, then the end
    expect(hexOf(prot, 0x11e00, 30)).toBe('48 8d 15 f9 8f fe ff b9 16 cb 00 00 b0 a7 30 02 04 1d 48 ff c2 ff c9 75 f5 e9 62 94 fe ff')
    expect(0x18000 + 7 - 0x10000 + 0xfe8ff9 - 0xff0000).toBe(0x1000) // lea: 18007 + FFFE8FF9 (mod 2^32) = 1000
    expect((0x18000 + 30 + 0xfffe9462) >>> 0).toBe(0x1480)
    const crashed = runs.filter((l) => l.startsWith('key ') && l.includes('exit code') && !l.includes('greets printed'))
    expect(crashed.length).toBe(5)
    expect(new Set(crashed.map((l) => l.split('exit code ')[1].slice(0, 8))).size).toBe(3)
    expect(answers(h02)).toEqual(['249', '140001480', 'c0000005', '5'])
  })
  it('lets a correct protector through with any key, and names each mistake', () => {
    expect(checkProtected(prot)).toBeNull()
    for (const [k, s] of [[0x51, 0x0f], [0, 1], [0xff, 0xff], [0x3c, 0x80]]) expect(checkProtected(protect(k, s))).toBeNull()
    expect(checkProtected(exe)).toContain('naked file')
    expect(checkProtected(protect(0x5a, 0))).toContain('step 0')
    const edit = (at: number, bytes: number[]) => {
      const f = prot.slice()
      f.set(bytes, at)
      return f
    }
    expect(checkProtected(edit(0x78 + 24 + 240 + 36, [0x20, 0, 0, 0x60]))).toContain('not writable')
    expect(checkProtected(edit(0x10a60, [0x00, 0x15, 0x00, 0x40, 0x01]))).toContain('TLS callbacks')
    expect(checkProtected(edit(0x11e00 + 13, [0xa8]))).toContain('not the original code')
    expect(checkProtected(edit(0x11e00 + 26, [0x63]))).toContain('140001481')
    expect(checkProtected(edit(0x11e00 + 3, [0xfa]))).toContain('140001001')
    expect(checkProtected(edit(0x11e00 + 8, [0x00, 0x10]))).toContain('1000h bytes')
    expect(checkProtected(edit(0x78 + 24 + 16, [0x80, 0x14, 0, 0]))).toContain('still the old one')
    expect(checkProtected(edit(0x78 + 24 + 56, [0, 0x80, 1, 0]))).toContain('SizeOfImage')
    expect(checkProtected(edit(0x11e00 + 14, [0x90]))).toContain('30-byte stub')
  })
})
