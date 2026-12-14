// The background tune is data plus a scheduler. The data and the volume curve are checked here; the sound is not.
import { describe, expect, it } from 'vitest'
import { gainOf } from '@/lib/music'
import { BPM, LOOP_FROM, SONG, STEPS_PER_BAR, hertz, midiOf, nextStep, stepSeconds } from '@/lib/song'

describe('the house tune', () => {
  it('is whole bars, and loops on a bar line after the intro', () => {
    expect(SONG.length % STEPS_PER_BAR).toBe(0)
    expect(SONG.length).toBe(20 * STEPS_PER_BAR)
    expect(LOOP_FROM).toBe(4 * STEPS_PER_BAR)
    expect(nextStep(0)).toBe(1)
    expect(nextStep(SONG.length - 1)).toBe(LOOP_FROM)
    expect(Math.round(SONG.length * stepSeconds)).toBe(63) // twenty slow bars: about a minute
    expect(BPM).toBeLessThan(90)
  })
  it('stays in A minor and out of the shrill octaves', () => {
    const scale = new Set([9, 11, 0, 2, 4, 5, 7]) // A B C D E F G
    for (const step of SONG)
      for (const n of step) {
        expect(scale.has(n.midi % 12), `${n.ch} ${n.midi}`).toBe(true)
        expect(n.midi).toBeGreaterThanOrEqual(midiOf('E1'))
        expect(n.midi).toBeLessThanOrEqual(midiOf('B5'))
      }
  })
  it('never lets a melody note run into the next one or over the end of its bar', () => {
    let busyUntil = 0
    SONG.forEach((step, at) => {
      for (const n of step.filter((x) => x.ch === 'lead')) {
        expect(at).toBeGreaterThanOrEqual(busyUntil)
        busyUntil = at + n.len
        expect((at % STEPS_PER_BAR) + n.len).toBeLessThanOrEqual(STEPS_PER_BAR)
      }
    })
  })
  it('starts with the broken chords alone, then all three voices', () => {
    expect(new Set(SONG.slice(0, LOOP_FROM).flat().map((n) => n.ch))).toEqual(new Set(['arp']))
    expect(new Set(SONG.flat().map((n) => n.ch))).toEqual(new Set(['arp', 'bass', 'lead'])) // and no drums
  })
  it('is slow and sparse: melody notes last at least an eighth, most of them much longer', () => {
    const lead = SONG.flat().filter((n) => n.ch === 'lead')
    expect(Math.min(...lead.map((n) => n.len))).toBeGreaterThanOrEqual(2)
    expect(lead.reduce((a, n) => a + n.len, 0) / lead.length).toBeGreaterThan(4)
  })
  it('knows its notes', () => {
    expect(midiOf('A4')).toBe(69)
    expect(midiOf('C4')).toBe(60)
    expect(hertz(69)).toBe(440)
    expect(hertz(81)).toBe(880)
  })
})

describe('volume', () => {
  it('is silent at 0, rises all the way, and never clips the mix', () => {
    expect(gainOf(0)).toBe(0)
    for (let v = 5; v <= 100; v += 5) expect(gainOf(v)).toBeGreaterThan(gainOf(v - 5))
    expect(gainOf(100)).toBeLessThanOrEqual(0.6)
    expect(gainOf(-20)).toBe(0)
    expect(gainOf(400)).toBe(gainOf(100))
  })
})
