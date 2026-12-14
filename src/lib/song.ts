// The house tune: a keygen-style chiptune, written here as data. No audio files: music.ts plays it with oscillators.
// Four channels, sixteen steps to the bar. A minor, 126 beats per minute.

export const BPM = 126
export const STEPS_PER_BAR = 16

export type Channel = 'lead' | 'arp' | 'bass' | 'kick' | 'snare' | 'hat'
/** one sound: which channel, which key (MIDI number, 69 = A4; unused by drums), how many steps it lasts */
export interface Note {
  ch: Channel
  midi: number
  len: number
}

const NAMES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
export const midiOf = (name: string) => 12 * (Number(name.slice(-1)) + 1) + NAMES[name[0]] + (name[1] === '#' ? 1 : 0)

// chord = the three keys the arpeggio runs over; the first one is also the bass
const CHORDS: Record<string, string[]> = {
  Am: ['A3', 'C4', 'E4'],
  F: ['F3', 'A3', 'C4'],
  C: ['C4', 'E4', 'G4'],
  G: ['G3', 'B3', 'D4'],
  Em: ['E3', 'G3', 'B3'],
}
const ARP = [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 4, 3, 2, 1, 2, 1] // index into the chord, running up into the next octave
const BASS = [0, -1, 0, -1, 12, -1, 0, -1, 0, -1, 12, -1, 0, -1, 12, -1] // semitones above the root, -1 = silence
const KICK = [0, 6, 8, 14]
const SNARE = [4, 12]
const HAT = [2, 6, 10, 14, 15]

// a melody bar: sixteen tokens. A key starts a note, "-" holds it, "." is silence
const TUNE_A = [
  'E5 - - C5 - - A4 - B4 - C5 - E5 - - -',
  'F5 - - E5 - - C5 - A4 - - - C5 - D5 -',
  'E5 - - G5 - - E5 - D5 - C5 - D5 - E5 -',
  'D5 - - B4 - - G4 - B4 - D5 - - - . .',
]
const TUNE_B = [
  'A5 - G5 - E5 - - - C5 - E5 - A5 - G5 -',
  'F5 - - - A5 - - G5 - - F5 - E5 - C5 -',
  'D5 - - G5 - - B5 - - A5 - G5 - D5 - -',
  'E5 - - - B4 - - - E5 - G5 - B5 - - -',
]

interface Section {
  chords: string[]
  tune?: string[]
  bass: boolean
  drums: boolean
}
const FIRST = ['Am', 'F', 'C', 'G']
const SECOND = ['Am', 'F', 'G', 'Em']
/** played once, then the tune goes round from LOOP_FROM */
const SECTIONS: Section[] = [
  { chords: FIRST, bass: false, drums: false }, // intro: the arpeggio alone
  { chords: FIRST, bass: true, drums: true },
  { chords: FIRST, tune: TUNE_A, bass: true, drums: true },
  { chords: SECOND, tune: TUNE_B, bass: true, drums: true },
  { chords: FIRST, tune: TUNE_A, bass: true, drums: true },
  { chords: SECOND, bass: true, drums: false }, // breakdown
]
const LOOP_FROM_SECTION = 1

function bar(chord: string, tune: string | undefined, s: Section): Note[][] {
  const keys = CHORDS[chord].map(midiOf)
  const steps: Note[][] = Array.from({ length: STEPS_PER_BAR }, () => [])
  ARP.forEach((i, at) => steps[at].push({ ch: 'arp', midi: keys[i % 3] + 12 * Math.floor(i / 3), len: 1 }))
  if (s.bass) BASS.forEach((up, at) => up >= 0 && steps[at].push({ ch: 'bass', midi: keys[0] - 12 + up, len: 2 }))
  if (s.drums) {
    for (const at of KICK) steps[at].push({ ch: 'kick', midi: 0, len: 1 })
    for (const at of SNARE) steps[at].push({ ch: 'snare', midi: 0, len: 1 })
    for (const at of HAT) steps[at].push({ ch: 'hat', midi: 0, len: 1 })
  }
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
