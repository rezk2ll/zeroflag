// Act 5: the capstone and the other jobs. What the missions quote from a tool must be that tool's real output.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { GLASSHOUSE_PHRASE, checkGlasshouseDump } from '@/lib/checks'
import { h01 } from '@/content/missions/h01'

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
