// Act 1, second half: the checks must agree with what the proof scripts ran on the real programs
// (targets/solutions/test_<target>.py), and the missions must quote the bytes that are really in the files.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { checkCleanerPatch, checkPhonebookPatch, checkTrialPatch, cleanerSerial, vaToOffset } from '@/lib/checks'

const load = (n: string) => new Uint8Array(readFileSync(`public/bin/${n}`))
const put = (g: Uint8Array, va: number, hex: string) => {
  const o = vaToOffset(g, va)
  hex.match(/../g)!.forEach((h, i) => (g[o + i] = parseInt(h, 16)))
  return g
}
const patched = (exe: Uint8Array, ...ps: [number, string][]) => ps.reduce((g, [va, hex]) => put(g, va, hex), exe.slice())
const ascii = (s: string, len: number) => [...s.padEnd(len, '\0')].map((c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join('')
const bytes = (exe: Uint8Array, va: number, n: number) => [...exe.slice(vaToOffset(exe, va), vaToOffset(exe, va) + n)].map((b) => b.toString(16).padStart(2, '0')).join(' ')

describe('c06 Make it look right (phonebook64.exe)', () => {
  const exe = load('phonebook64.exe')
  const TITLE: [number, string] = [0x14000f00c, ascii('PhoneBook 64 - Registered', 36)]
  const J: [number, string][] = [
    [0x1400013c3, 'e91301000090'],
    [0x140001480, 'eb'],
    [0x1400013fb, 'eb'],
  ]
  it('has the bytes the mission quotes', () => {
    expect(bytes(exe, 0x1400013c3, 2)).toBe('0f 8c')
    expect(bytes(exe, 0x140001480, 1)).toBe('7c')
    expect(bytes(exe, 0x1400013fb, 1)).toBe('75')
    expect(vaToOffset(exe, 0x140015040)).toBe(0x12040)
    expect(vaToOffset(exe, 0x14000f00c)).toBe(0xd60c)
    expect(String.fromCharCode(...exe.slice(0xd60c, 0xd60c + 35))).toBe('PhoneBook 64 - UNREGISTERED VERSION')
    expect(exe[0xd60c + 35]).toBe(0)
  })
  it('accepts the releases the proof ran', () => {
    expect(checkPhonebookPatch(patched(exe, ...J, TITLE))).toBeNull()
    expect(checkPhonebookPatch(patched(exe, [0x140015040, '01'], TITLE))).toBeNull()
    expect(checkPhonebookPatch(patched(exe, [0x1400013cb, 'e90b01000090'], [0x140001484, 'eb'], [0x1400013fb, 'eb'], TITLE))).toBeNull()
  })
  it('names what is still wrong', () => {
    expect(checkPhonebookPatch(exe)).toMatch(/Nothing changed/)
    expect(checkPhonebookPatch(patched(exe, TITLE))).toMatch(/fifth entry/)
    expect(checkPhonebookPatch(patched(exe, J[0]))).toMatch(/fourth group/)
    expect(checkPhonebookPatch(patched(exe, J[0], J[1]))).toMatch(/red/)
    expect(checkPhonebookPatch(patched(exe, ...J))).toMatch(/title bar still says/)
    expect(checkPhonebookPatch(patched(exe, [0x140015040, '01']))).toMatch(/title bar still says/)
    expect(checkPhonebookPatch(patched(exe, ...J, [0x14000f00c, ascii('X'.repeat(36), 36)]))).toMatch(/no zero byte/)
    expect(checkPhonebookPatch(patched(exe, ...J, [0x14000f00c, ascii('', 36)]))).toMatch(/empty title/)
    expect(checkPhonebookPatch(patched(exe, ...J, [0x14000f00c, ascii('PhoneBook', 9) + '90'.repeat(26) + '00']))).toMatch(/not printable/)
    expect(checkPhonebookPatch(load('trial64.exe'))).toMatch(/not phonebook64/)
  })
})

describe('c07 Thirty days (trial64.exe)', () => {
  const exe = load('trial64.exe')
  it('has the bytes the mission quotes', () => {
    expect(bytes(exe, 0x1400010d7, 4)).toBe('44 8b 7d e0')
    expect(bytes(exe, 0x14000114c, 1)).toBe('7c')
    expect(bytes(exe, 0x140001330, 1)).toBe('7c')
  })
  it('accepts every clean patch the proof ran and no other', () => {
    for (const h of ['4531ff90', '4533ff90', '904531ff', '4183e700', '4529ff90']) expect(checkTrialPatch(patched(exe, [0x1400010d7, h])), h).toBeNull()
    expect(checkTrialPatch(exe)).toMatch(/Nothing changed/)
    expect(checkTrialPatch(patched(exe, [0x14000114c, 'eb'], [0x140001330, 'eb']))).toMatch(/run 6 of your 5/)
    expect(checkTrialPatch(patched(exe, [0x14000114c, 'eb']))).toMatch(/One of the two jumps/)
    expect(checkTrialPatch(patched(exe, [0x1400010d7, '90909090']))).toMatch(/not into something we ran/)
    expect(checkTrialPatch(load('cleaner64.exe'))).toMatch(/not trial64/)
  })
})

describe('c08 Follow the API (cleaner64.exe)', () => {
  const exe = load('cleaner64.exe')
  it('has the bytes the mission quotes', () => {
    expect(bytes(exe, 0x140001030, 2)).toBe('0f 0b')
    expect(bytes(exe, 0x1400014b7, 2)).toBe('0f 84')
    expect(bytes(exe, 0x140001690, 1)).toBe('55')
    expect(bytes(exe, 0x140001517, 1)).toBe('e8')
  })
  it('makes the serials the real program accepted in the proof', () => {
    expect(cleanerSerial('Lena')).toBe('SC-594628')
    expect(cleanerSerial('kestrel')).toBe('SC-293790')
    expect(cleanerSerial('mov_eax')).toBe('SC-522451')
    expect(cleanerSerial('patchwork')).toBe('SC-062295')
    expect(cleanerSerial('OFFBY1')).toBe('SC-795243')
  })
  it('wants the real check patched, not the front door', () => {
    expect(checkCleanerPatch(patched(exe, [0x140001690, 'b001c3']))).toBeNull()
    expect(checkCleanerPatch(patched(exe, [0x140001690, 'b801000000c3']))).toBeNull()
    expect(checkCleanerPatch(patched(exe, [0x1400014b7, '909090909090'], [0x140001690, 'b001c3']))).toBeNull()
    expect(checkCleanerPatch(exe)).toMatch(/untouched/)
    expect(checkCleanerPatch(patched(exe, [0x1400014b7, '909090909090']))).toMatch(/front door/)
    expect(checkCleanerPatch(patched(exe, [0x140001690, 'b000c3']))).toMatch(/anything but zero/)
    expect(checkCleanerPatch(patched(exe, [0x140001690, 'c3']))).toMatch(/bare/)
    expect(checkCleanerPatch(load('trial64.exe'))).toMatch(/not cleaner64/)
  })
})
