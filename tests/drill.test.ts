// What the quick drill says to a wrong answer.
import { describe, expect, it } from 'vitest'
import { decimalOfHex, missText } from '@/lib/drill'

const HEX = 'What is `0x7F + 1` in hex?'

describe('a wrong drill answer', () => {
  it('does not repeat the hint, which has its own button', () => {
    expect(missText(HEX, '129', '80')).toBe('Not yet. Try again: wrong answers cost nothing.')
    expect(missText(HEX, '7g', '80')).toMatch(/^Not yet/)
  })
  it('says so when the number is right but written in decimal', () => {
    expect(missText(HEX, '128', '80')).toBe('Right number, wrong base: 128 is the decimal value. Write it in hex.')
    expect(missText('Write decimal 255 in hex.', '255', 'ff')).toMatch(/^Right number, wrong base: 255/)
  })
  it('keeps that for questions that ask for hex', () => {
    expect(missText('What is `0xFF` in decimal?', '597', '255')).toMatch(/^Not yet/) // 0x255 is 597: a coincidence
    expect(missText('How many bytes, in hex?', '16', '1-0')).toMatch(/^Not yet/)
  })
  it('says so when a byte was asked for and the instruction was named', () => {
    const ask = 'And which byte goes over the `74` to make that `je` jump always?'
    expect(missText(ask, 'jmp', 'eb')).toBe("That is the instruction's name. This one wants its byte: what does a hex editor show for jmp?")
    expect(missText(ask, 'jmp short', 'eb')).toMatch(/for jmp\?$/)
    expect(missText('Which bytes?', 'nop', '90 90')).toMatch(/instruction's name/)
    expect(missText(ask, 'jumper', 'eb')).toMatch(/^Not yet/)
    expect(missText('Which instruction?', 'jmp', 'je')).toMatch(/^Not yet/) // the answer is a name here, not a byte
  })
  it('notices an empty box', () => {
    expect(missText(HEX, '', '80')).toBe('Nothing typed yet.')
  })
})

describe('a register read in decimal', () => {
  it('is the hex answer written as a decimal number', () => {
    expect(decimalOfHex('16', '10')).toBe(true)
    expect(decimalOfHex(' 255 ', 'FF')).toBe(true)
  })
  it('is not a wrong number, a hex spelling, or a value that reads the same in both bases', () => {
    expect(decimalOfHex('17', '10')).toBe(false)
    expect(decimalOfHex('0x10', '10')).toBe(false)
    expect(decimalOfHex('9', '9')).toBe(false)
    expect(decimalOfHex('', '10')).toBe(false)
  })
})

describe('hints that open on a click', () => {
  it('turns {?text?} into a reveal, with code and bold still working inside and around it', async () => {
    const { inline } = await import('@/lib/rich')
    const { Reveal } = await import('@/components/Reveal')
    const parts = inline('`shr r8d, 1` {?Half of the **character**, not `m`.?} done') as { type?: unknown; props?: { children?: unknown } }[]
    const reveal = parts.find((p) => p && p.type === Reveal)
    expect(reveal).toBeTruthy()
    expect(JSON.stringify(reveal!.props!.children)).toContain('character')
    expect(parts.some((p) => p && p.type === 'code')).toBe(true)
    expect(parts[parts.length - 1]).toBe(' done')
  })
  it('leaves braces in code alone', async () => {
    const { inline } = await import('@/lib/rich')
    const { Reveal } = await import('@/components/Reveal')
    const parts = inline('`if (a || b) { x? }` and {not a reveal}') as { type?: unknown }[]
    expect(parts.some((p) => p && p.type === Reveal)).toBe(false)
  })
})

describe('spaces never decide a drill answer', () => {
  it('takes bytes with or without spaces between them', async () => {
    const { sameAnswer } = await import('@/lib/drill')
    expect(sameAnswer('03000000', '03 00 00 00')).toBe(true)
    expect(sameAnswer('03 00 00 00', '03 00 00 00')).toBe(true)
    expect(sameAnswer(' 03  00 00 00 ', '03 00 00 00')).toBe(true)
    expect(sameAnswer('0F84', '0f 84')).toBe(true)
    expect(sameAnswer('00000003', '03 00 00 00')).toBe(false)
    expect(sameAnswer('03 00 00', '03 00 00 00')).toBe(false)
  })
  it('keeps taking 0x, a trailing h and leading zeros on single numbers', async () => {
    const { sameAnswer } = await import('@/lib/drill')
    expect(sameAnswer('0xEB', 'EB')).toBe(true)
    expect(sameAnswer('ebh', 'EB')).toBe(true)
    expect(sameAnswer('0256', '256')).toBe(true)
    expect(sameAnswer('257', '256')).toBe(false)
  })
  it('every drill answer in the missions still matches itself, spaced or not', async () => {
    const { PLAYABLE } = await import('@/content/curriculum')
    const { sameAnswer } = await import('@/lib/drill')
    let n = 0
    for (const m of PLAYABLE) for (const s of m.steps ?? []) if (s.kind === 'hex') for (const r of s.rounds) {
      n++
      expect(sameAnswer(r.answer, r.answer)).toBe(true)
      expect(sameAnswer(r.answer.replace(/ /g, ''), r.answer)).toBe(true)
    }
    expect(n).toBeGreaterThan(20)
  })
})
