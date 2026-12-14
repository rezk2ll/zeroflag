// The background tunes are data plus a scheduler. The data and the volume curve are checked here; the sound is not.
import { describe, expect, it } from 'vitest'
import { gainOf } from '@/lib/music'
import { STEPS_PER_BAR, TRACKS, hertz, midiOf, nextStep, stepSeconds, trackOf } from '@/lib/song'

const DRUMS = ['kick', 'snare', 'hat']

describe('the jukebox', () => {
  it('lists four tunes, calmest first, each with its own id and name', () => {
    expect(TRACKS.map((t) => t.id)).toEqual(['last-page', 'three-am', 'nfo-scroll', 'keygen'])
    expect(new Set(TRACKS.map((t) => t.name)).size).toBe(4)
    expect(TRACKS.map((t) => t.bpm)).toEqual([76, 60, 92, 126])
    expect(TRACKS.filter((t) => t.sound === 'soft').length).toBe(3)
  })
  it('falls back to the first tune for an id it does not know', () => {
    expect(trackOf('keygen').name).toBe('keygen.exe')
    expect(trackOf('gone').id).toBe('last-page')
    expect(trackOf('').id).toBe('last-page')
  })
  it('knows its notes', () => {
    expect(midiOf('A4')).toBe(69)
    expect(midiOf('C4')).toBe(60)
    expect(hertz(69)).toBe(440)
    expect(hertz(81)).toBe(880)
  })
})

describe.each(TRACKS)('tune "$name"', (t) => {
  const notes = t.steps.flat()
  it('is whole bars, and loops on a bar line after a four-bar intro', () => {
    expect(t.steps.length % (4 * STEPS_PER_BAR)).toBe(0)
    expect(t.loopFrom).toBe(4 * STEPS_PER_BAR)
    expect(nextStep(t, 0)).toBe(1)
    expect(nextStep(t, t.steps.length - 1)).toBe(t.loopFrom)
    const seconds = t.steps.length * stepSeconds(t)
    expect(seconds).toBeGreaterThan(35)
    expect(seconds).toBeLessThan(80)
  })
  it('stays on the white keys and out of the shrill octaves', () => {
    const scale = new Set([9, 11, 0, 2, 4, 5, 7]) // A B C D E F G
    for (const n of notes.filter((x) => !DRUMS.includes(x.ch))) {
      expect(scale.has(n.midi % 12), `${n.ch} ${n.midi}`).toBe(true)
      expect(n.midi).toBeGreaterThanOrEqual(midiOf('C2'))
      expect(n.midi).toBeLessThanOrEqual(midiOf('B5'))
    }
  })
  it('never lets a melody note run into the next one or over the end of its bar', () => {
    let busyUntil = 0
    t.steps.forEach((step, at) => {
      for (const n of step.filter((x) => x.ch === 'lead')) {
        expect(at).toBeGreaterThanOrEqual(busyUntil)
        busyUntil = at + n.len
        expect((at % STEPS_PER_BAR) + n.len).toBeLessThanOrEqual(STEPS_PER_BAR)
      }
    })
  })
  it('starts with the broken chords alone, and has a melody and a bass later', () => {
    expect(new Set(t.steps.slice(0, t.loopFrom).flat().map((n) => n.ch))).toEqual(new Set(['arp']))
    expect(notes.some((n) => n.ch === 'lead')).toBe(true)
    expect(notes.some((n) => n.ch === 'bass')).toBe(true)
  })
  it(t.sound === 'soft' ? 'is calm: no kick, no snare, long melody notes' : 'has the full drum kit', () => {
    const lead = notes.filter((n) => n.ch === 'lead')
    if (t.sound === 'soft') {
      expect(notes.some((n) => n.ch === 'kick' || n.ch === 'snare')).toBe(false)
      expect(Math.min(...lead.map((n) => n.len))).toBeGreaterThanOrEqual(2)
      expect(lead.reduce((a, n) => a + n.len, 0) / lead.length).toBeGreaterThan(4)
    } else for (const d of DRUMS) expect(notes.some((n) => n.ch === d)).toBe(true)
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
