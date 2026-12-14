// The house tune: slow, sad and quiet, in the manner of the calm tracker tunes old keygens played.
// Written here as data. No audio files: music.ts plays it with oscillators.
// Three voices, sixteen steps to the bar. A minor, 76 beats per minute, no drums.

export const BPM = 76
export const STEPS_PER_BAR = 16

export type Channel = 'lead' | 'arp' | 'bass'
/** one sound: which voice, which key (MIDI number, 69 = A4), how many steps it lasts */
export interface Note {
  ch: Channel
  midi: number
  len: number
}

const NAMES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
export const midiOf = (name: string) => 12 * (Number(name.slice(-1)) + 1) + NAMES[name[0]] + (name[1] === '#' ? 1 : 0)

// chord = the three keys the broken chord runs over; the first one is also the bass
const CHORDS: Record<string, string[]> = {
  Am: ['A3', 'C4', 'E4'],
  Em: ['E3', 'G3', 'B3'],
  F: ['F3', 'A3', 'C4'],
  C: ['C4', 'E4', 'G4'],
  Dm: ['D3', 'F3', 'A3'],
  G: ['G3', 'B3', 'D4'],
}
// one key every second step: up through the chord into the next octave and back, like a music box
const ARP = [0, 2, 3, 4, 3, 2, 4, 2]

// a melody bar: sixteen tokens. A key starts a note, "-" holds it, "." is silence. Long notes, falling lines
const TUNE_A = [
  'E5 - - - - - D5 - C5 - - - - - A4 -',
  'B4 - - - - - - - G4 - - - B4 - - -',
  'C5 - - - - - A4 - F4 - - - A4 - C5 -',
  'E5 - - - D5 - - - C5 - - - - - . .',
]
const TUNE_B = [
  'F5 - - - - - E5 - D5 - - - - - A4 -',
  'C5 - - - - - - - E5 - - - A4 - - -',
  'A4 - - - C5 - - - F5 - - - E5 - - -',
  'D5 - - - - - B4 - G4 - - - - - - -',
]

interface Section {
  chords: string[]
  tune?: string[]
  bass: boolean
}
const FIRST = ['Am', 'Em', 'F', 'C']
const SECOND = ['Dm', 'Am', 'F', 'G']
/** played once, then the tune goes round from LOOP_FROM */
const SECTIONS: Section[] = [
  { chords: FIRST, bass: false }, // intro: the broken chords alone
  { chords: FIRST, tune: TUNE_A, bass: true },
  { chords: SECOND, tune: TUNE_B, bass: true },
  { chords: FIRST, tune: TUNE_A, bass: true },
  { chords: SECOND, bass: true }, // a breath before it comes round again
]
const LOOP_FROM_SECTION = 1

function bar(chord: string, tune: string | undefined, s: Section): Note[][] {
  const keys = CHORDS[chord].map(midiOf)
  const steps: Note[][] = Array.from({ length: STEPS_PER_BAR }, () => [])
  ARP.forEach((i, n) => steps[n * 2].push({ ch: 'arp', midi: keys[i % 3] + 12 * Math.floor(i / 3), len: 3 }))
  if (s.bass) steps[0].push({ ch: 'bass', midi: keys[0] - 12, len: STEPS_PER_BAR })
  if (tune) {
    const tokens = tune.split(' ')
    tokens.forEach((t, at) => {
      if (t === '-' || t === '.') return
      let len = 1
      while (tokens[at + len] === '-') len++
      steps[at].push({ ch: 'lead', midi: midiOf(t), len })
    })
  }
  return steps
}

/** the whole tune, one entry per step, each with the notes that start there */
export const SONG: Note[][] = SECTIONS.flatMap((s) => s.chords.flatMap((c, i) => bar(c, s.tune?.[i], s)))
export const LOOP_FROM = LOOP_FROM_SECTION * 4 * STEPS_PER_BAR
/** which step plays after this one */
export const nextStep = (at: number) => (at + 1 < SONG.length ? at + 1 : LOOP_FROM)
export const stepSeconds = 60 / BPM / 4
export const hertz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
