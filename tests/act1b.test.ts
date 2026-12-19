// Act 1, missions c09 to c12: the checks against the real files, and every number the missions quote.
// What the patched programs really do is proven in targets/solutions/test_<target>.py (run in the lab VM).
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { checkMenustudioPatch, checkNetNag, checkPlannerPatch, checkTypewriterPatch, netHeap, netSerial, plannerSerial, vaToOffset } from '@/lib/checks'
import { c09 } from '@/content/missions/c09'
import { c12 } from '@/content/missions/c12'

const load = (n: string) => new Uint8Array(readFileSync(`public/bin/${n}`))
const put = (g: Uint8Array, va: number, hex: string) => {
  const o = va < 0x100000 ? va : vaToOffset(g, va)
  hex.match(/../g)!.forEach((h, i) => (g[o + i] = parseInt(h, 16)))
  return g
}
const patched = (exe: Uint8Array, ...ps: [number, string][]) => ps.reduce((g, [va, hex]) => put(g, va, hex), exe.slice())
const bytes = (exe: Uint8Array, off: number, n: number) => [...exe.slice(off, off + n)].map((b) => b.toString(16).padStart(2, '0')).join(' ')
const rel = (from: number, to: number) => {
  const d = (to - (from + 5)) >>> 0
  return [0, 8, 16, 24].map((s) => ((d >>> s) & 255).toString(16).padStart(2, '0')).join('')
}
const sections = (f: Uint8Array) => {
  const dv = new DataView(f.buffer, f.byteOffset, f.byteLength)
  const pe = dv.getUint32(0x3c, true)
  const s0 = pe + 24 + dv.getUint16(pe + 20, true)
  return Array.from({ length: dv.getUint16(pe + 6, true) }, (_, i) => {
    const o = s0 + 40 * i
    return { at: o, name: String.fromCharCode(...f.slice(o, o + 8)).replace(/\0+$/, ''), vsize: dv.getUint32(o + 8, true), va: dv.getUint32(o + 12, true), rsize: dv.getUint32(o + 16, true), raw: dv.getUint32(o + 20, true) }
  })
}
const hexAnswers = (m: { steps?: unknown[] }) => (m.steps as { kind: string; rounds?: { answer: string }[] }[]).filter((s) => s.kind === 'hex').flatMap((s) => s.rounds!.map((r) => r.answer))

describe('c09 Address arithmetic (typewriter64.exe)', () => {
  const exe = load('typewriter64.exe')
  it('has the section table and the offsets the mission teaches', () => {
    const s = sections(exe)
    expect(exe.length).toBe(74752)
    expect(s[0]).toMatchObject({ at: 0x180, name: '.text', va: 0x1000, raw: 0x400 })
    expect(s[1]).toMatchObject({ name: '.rdata', va: 0xe000, raw: 0xd400 })
    expect(s.find((x) => x.name === '.data')).toMatchObject({ va: 0x14000, raw: 0x11c00 })
    expect(vaToOffset(exe, 0x14000121a)).toBe(0x61a)
    expect(bytes(exe, 0x61a, 2)).toBe('74 36')
    expect(vaToOffset(exe, 0x140001280)).toBe(0x680)
    expect(String.fromCharCode(...exe.slice(0xd47f, 0xd47f + 13))).toBe('Wrong serial!')
    expect(vaToOffset(exe, 0x14000e07f)).toBe(0xd47f)
    expect(vaToOffset(exe, 0x140014010)).toBe(0x11c10)
    expect(hexAnswers(c09)).toEqual(['TW64-LENA-151', '1A8', 'E000', 'D400', '1F8', '14000', '11C00', '1280', '680', 'D47F', '140014010'])
  })
  it('lets the student read the section table out of the header', () => {
    const s = sections(exe)
    // the way the step finds the table: e_lfanew at 3C, optional header size at PE + 14
    expect(bytes(exe, 0x3c, 4)).toBe('78 00 00 00')
    expect(bytes(exe, 0x8c, 2)).toBe('f0 00')
    expect(0x78 + 0x18 + 0xf0).toBe(0x180)
    expect(bytes(exe, 0x18c, 4)).toBe('00 10 00 00')
    expect(bytes(exe, 0x194, 4)).toBe('00 04 00 00')
    expect(s[1].at).toBe(0x1a8)
    expect(s[2].name).toBe('.buildid')
    expect(s[3]).toMatchObject({ at: 0x1f8, name: '.data' })
    expect(bytes(exe, 0x1b4, 4)).toBe('00 e0 00 00')
    expect(bytes(exe, 0x1bc, 4)).toBe('00 d4 00 00')
    expect(bytes(exe, 0x204, 4)).toBe('00 40 01 00')
    expect(bytes(exe, 0x20c, 4)).toBe('00 1c 01 00')
    // every hex dump row printed in the mission is what the file holds at that offset
    const rows = [...JSON.stringify(c09).matchAll(/([0-9A-F]{3})  ((?:[0-9A-F]{2} ){15}[0-9A-F]{2})  /g)]
    expect(rows.length).toBe(13)
    for (const [, at, hex] of rows) expect(bytes(exe, parseInt(at, 16), 16).toUpperCase()).toBe(hex)
  })
  it('spells the serial in its thirteen compares', () => {
    // cmp byte [rcx+n], imm8 is 80 79 nn imm (80 39 imm for n = 0)
    let o = 0x680
    let s = ''
    for (; o < 0x6e0 && s.length < 13; o++) {
      if (exe[o] === 0x80 && exe[o + 1] === 0x39) s += String.fromCharCode(exe[o + 2])
      else if (exe[o] === 0x80 && exe[o + 1] === 0x79 && exe[o + 2] === s.length) s += String.fromCharCode(exe[o + 3])
    }
    expect(s).toBe('TW64-LENA-151')
  })
  it('accepts the four patches the proof ran', () => {
    for (const h of ['9090', '7400', 'eb00']) expect(checkTypewriterPatch(patched(exe, [0x61a, h])), h).toBeNull()
    expect(checkTypewriterPatch(patched(exe, [0x680, 'b801000000c3']))).toBeNull()
    expect(checkTypewriterPatch(exe)).toMatch(/still holds/)
    expect(checkTypewriterPatch(patched(exe, [0x121a, '9090']))).toMatch(/still holds/)
    expect(checkTypewriterPatch(patched(exe, [0x61a, '7536']))).toMatch(/turns the jump around/)
    expect(checkTypewriterPatch(patched(exe, [0x61a, 'eb36']))).toMatch(/fall through/)
    expect(checkTypewriterPatch(load('trial64.exe'))).toMatch(/not typewriter64/)
  })
})

describe('c10 Not native (crackme64net.exe)', () => {
  const exe = load('crackme64net.exe')
  it('has the IL bytes the mission quotes', () => {
    expect(bytes(exe, 0x68c, 16)).toBe('72 2d 02 00 70 72 6d 02 00 70 28 16 00 00 0a 26')
    expect(bytes(exe, 0x65f, 2)).toBe('28 1b')
    expect(netHeap(exe, '#US')).toEqual([0xcc4, 0x298])
  })
  it('makes the serials the real program accepted', () => {
    expect(netSerial('Lena')).toBe('10864')
    expect(netSerial('kestrel')).toBe(String(('KESTREL'.split('').reduce((a, c) => a + c.charCodeAt(0) * 3, 0) % 90000) + 10000))
  })
  it('accepts a nopped nag and a recompiled program, and catches the pop', () => {
    expect(checkNetNag(exe)).toMatch(/still in `Main`/)
    expect(checkNetNag(patched(exe, [0x68c, '00'.repeat(16)]))).toBeNull()
    expect(checkNetNag(patched(exe, [0x68c, '00'.repeat(15)]))).toMatch(/left the `pop`/)
    expect(checkNetNag(new Uint8Array(readFileSync('tests/fixtures/crackme64net_recompiled.exe')))).toBeNull()
    expect(checkNetNag(patched(exe, [0x65f, '162a']))).toMatch(/still in `Main`/)
    expect(checkNetNag(patched(exe, [0xcc4 + 0x22d + 1, '58']))).toMatch(/still shows/)
    expect(checkNetNag(patched(exe, [0x68c, '00'.repeat(5)]))).toMatch(/still shows/)
    expect(checkNetNag(load('voicemail64.exe'))).toMatch(/not crackme64net/)
    expect(checkNetNag(load('trial64.exe'))).toMatch(/not crackme64net/)
  })
})

describe('c11 One patch is not enough (planner64.exe)', () => {
  const exe = load('planner64.exe')
  const G: [number, string][] = [0x14000142f, 0x140001439, 0x140001443].map((a) => [a, '90'.repeat(6)])
  it('has the table and the bytes the mission quotes', () => {
    expect(bytes(exe, vaToOffset(exe, 0x14000f0a0), 16)).toBe('f0 15 00 40 01 00 00 00 10 16 00 40 01 00 00 00')
    for (const [a] of G) expect(bytes(exe, vaToOffset(exe, a), 2)).toBe('0f 85')
    expect(bytes(exe, vaToOffset(exe, 0x1400014ae), 5)).toBe('40 20 f9 20 c1')
  })
  it('makes the serials the real program accepted', () => {
    expect(plannerSerial('Lena')).toBe('TP64-1884-0003')
    expect(plannerSerial('kestrel')).toBe('TP64-8254-1460')
    expect(plannerSerial('mov_eax')).toBe('TP64-0969-1501')
    expect(plannerSerial('patchwork')).toBe('TP64-9425-4114')
    expect(plannerSerial('x')).toBe('TP64-0120-0000')
  })
  it('accepts both guided routes and names what is missing', () => {
    expect(checkPlannerPatch(patched(exe, ...G, [0x1400014ae, 'b101909090']))).toBeNull()
    expect(checkPlannerPatch(patched(exe, ...G, [0x14000f0a0, '1016004001000000']))).toBeNull()
    expect(checkPlannerPatch(exe)).toMatch(/Nothing changed/)
    expect(checkPlannerPatch(patched(exe, [0x1400014ae, 'b101909090']))).toMatch(/length check at 14000142F, the first dash at 140001439, the second dash at 140001443 still jump away/)
    expect(checkPlannerPatch(patched(exe, G[0], G[1], [0x1400014ae, 'b101909090']))).toMatch(/the second dash at 140001443 still jumps away/)
    expect(checkPlannerPatch(patched(exe, ...G))).toMatch(/Force `cl` to 1/)
    expect(checkPlannerPatch(patched(exe, ...G, [0x1400014ae, 'b102909090']))).toMatch(/two entries/)
    expect(checkPlannerPatch(patched(exe, ...G, [0x1400014ae, 'b100909090']))).toMatch(/badboy/)
    expect(checkPlannerPatch(load('trial64.exe'))).toMatch(/not planner64/)
  })
})

describe('c12 Code cave (menustudio64.exe)', () => {
  const exe = load('menustudio64.exe')
  const CAVE = 0x14000e4f0
  const JMP: [number, string] = [0x140001991, 'e9' + rel(0x140001991, CAVE) + '9090']
  it('has the cave and the numbers the mission quotes', () => {
    const t = sections(exe)[0]
    expect(t).toMatchObject({ name: '.text', vsize: 0xd4e6, rsize: 0xd600, va: 0x1000 })
    expect([...new Set(exe.slice(t.raw + t.vsize, t.raw + t.rsize))].every((b) => b === 0xcc || b === 0)).toBe(true)
    expect(bytes(exe, vaToOffset(exe, 0x140001991), 7)).toBe('44 01 c0 48 83 c4 28')
    expect(JMP[1]).toBe('e95acb00009090')
    expect(vaToOffset(exe, 0x140015000)).toBe(0x12400)
    expect(exe[0x12400]).toBe(0)
    expect(hexAnswers(c12)).toEqual(['11A', 'CB5A', 'E9 5A CB 00 00'])
    expect(0xd600 - 0xd4e6).toBe(0x11a)
  })
  it('accepts the inline patch and the no-cave rewrite the proof ran', () => {
    expect(checkMenustudioPatch(patched(exe, JMP, [CAVE, 'b804000000' + '4883c428' + 'e9' + rel(CAVE + 9, 0x140001998)]))).toBeNull()
    expect(checkMenustudioPatch(patched(exe, [0x140001989, 'b804000000' + '90'.repeat(6)]))).toBeNull()
    expect(checkMenustudioPatch(patched(exe, JMP, [CAVE, '4883c428' + 'b804000000' + 'e9' + rel(CAVE + 9, 0x140001998)]))).toBeNull()
  })
  it('explains the usual ways to get it wrong', () => {
    expect(checkMenustudioPatch(exe)).toMatch(/Nothing changed/)
    expect(checkMenustudioPatch(patched(exe, [0x12400, '01']))).toMatch(/one-byte way/)
    expect(checkMenustudioPatch(patched(exe, JMP))).toMatch(/runs into `CC`/)
    expect(checkMenustudioPatch(patched(exe, JMP, [CAVE, 'b804000000' + 'e9' + rel(CAVE + 5, 0x140001998)]))).toMatch(/never ran/)
    expect(checkMenustudioPatch(patched(exe, JMP, [CAVE, 'b804000000' + 'e9' + rel(CAVE + 5, 0x140001994)]))).toMatch(/middle of the bytes/)
    expect(checkMenustudioPatch(patched(exe, JMP, [CAVE, 'b805000000' + '4883c428' + 'e9' + rel(CAVE + 9, 0x140001998)]))).toMatch(/always returns 5/)
    expect(checkMenustudioPatch(patched(exe, JMP, [CAVE, '4883c428' + 'e9' + rel(CAVE + 4, 0x140001998)]))).toMatch(/Nothing on the way sets it to 4/)
    expect(checkMenustudioPatch(patched(exe, [0x140001991, 'b804000000']))).toMatch(/never ran|do not follow/)
    expect(checkMenustudioPatch(load('trial64.exe'))).toMatch(/not menustudio64/)
  })
})
