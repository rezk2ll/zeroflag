// The jukebox: a few tunes in the manner of old keygen and tracker music, written here as data.
// No audio files: music.ts plays them with oscillators. Sixteen steps to the bar, white keys only (A minor / C major).

export const STEPS_PER_BAR = 16

export type Channel = 'lead' | 'arp' | 'bass' | 'kick' | 'snare' | 'hat'
/** one sound: which voice, which key (MIDI number, 69 = A4; unused by drums), how many steps it lasts */
export interface Note {
  ch: Channel
  midi: number
  len: number
}
export interface Track {
  id: string
  name: string
  /** two or three words for the list */
  mood: string
  bpm: number
  /** soft: triangle waves and an echo. chip: square waves, the classic keygen sound */
  sound: 'soft' | 'chip'
  /** one entry per step, each with the notes that start there */
  steps: Note[][]
  /** the step the tune goes back to when it ends (the intro plays once) */
  loopFrom: number
}

const NAMES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
export const midiOf = (name: string) => 12 * (Number(name.slice(-1)) + 1) + NAMES[name[0]] + (name[1] === '#' ? 1 : 0)
export const hertz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

// chord = the three keys the broken chord runs over; the first one is also the bass
const CHORDS: Record<string, string[]> = {
  Am: ['A3', 'C4', 'E4'],
  Em: ['E3', 'G3', 'B3'],
  F: ['F3', 'A3', 'C4'],
  C: ['C4', 'E4', 'G4'],
  Dm: ['D3', 'F3', 'A3'],
  G: ['G3', 'B3', 'D4'],
}

interface Section {
  chords: string[]
  /** four melody bars: sixteen tokens each. A key starts a note, "-" holds it, "." is silence */
  tune?: string[]
  bass: boolean
  drums: boolean
}
interface Recipe extends Omit<Track, 'steps' | 'loopFrom'> {
  /** the broken chord: index into the chord (3 = its first key an octave up), one every `arpEvery` steps */
  arp: number[]
  arpEvery: number
  arpLen: number
  /** per step: semitones above the root, or -1 for nothing */
  bass: number[]
  bassLen: number
  kick: number[]
  snare: number[]
  hat: number[]
  sections: Section[]
  /** the section the tune goes back to */
  loopSection: number
}

function build(r: Recipe): Track {
  const steps = r.sections.flatMap((s) =>
    s.chords.flatMap((chord, i) => {
      const keys = CHORDS[chord].map(midiOf)
      const bar: Note[][] = Array.from({ length: STEPS_PER_BAR }, () => [])
      r.arp.forEach((k, n) => bar[n * r.arpEvery].push({ ch: 'arp', midi: keys[k % 3] + 12 * Math.floor(k / 3), len: r.arpLen }))
      if (s.bass) r.bass.forEach((up, at) => up >= 0 && bar[at].push({ ch: 'bass', midi: keys[0] - 12 + up, len: r.bassLen }))
      if (s.drums) {
        for (const at of r.kick) bar[at].push({ ch: 'kick', midi: 0, len: 1 })
        for (const at of r.snare) bar[at].push({ ch: 'snare', midi: 0, len: 1 })
        for (const at of r.hat) bar[at].push({ ch: 'hat', midi: 0, len: 1 })
      }
      const tokens = s.tune?.[i].split(' ') ?? []
      tokens.forEach((t, at) => {
        if (t === '-' || t === '.') return
        let len = 1
        while (tokens[at + len] === '-') len++
        bar[at].push({ ch: 'lead', midi: midiOf(t), len })
      })
      return bar
    }),
  )
  const { id, name, mood, bpm, sound } = r
  return { id, name, mood, bpm, sound, steps, loopFrom: r.loopSection * 4 * STEPS_PER_BAR }
}

const ROOT_ONLY = [0, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1]

const lastPage = build({
  id: 'last-page',
  name: 'last page',
  mood: 'slow, sad',
  bpm: 76,
  sound: 'soft',
  arp: [0, 2, 3, 4, 3, 2, 4, 2], // up through the chord and back, like a music box
  arpEvery: 2,
  arpLen: 3,
  bass: ROOT_ONLY,
  bassLen: 16,
  kick: [],
  snare: [],
  hat: [],
  loopSection: 1,
  sections: [
    { chords: ['Am', 'Em', 'F', 'C'], bass: false, drums: false },
    {
      chords: ['Am', 'Em', 'F', 'C'],
      tune: ['E5 - - - - - D5 - C5 - - - - - A4 -', 'B4 - - - - - - - G4 - - - B4 - - -', 'C5 - - - - - A4 - F4 - - - A4 - C5 -', 'E5 - - - D5 - - - C5 - - - - - . .'],
      bass: true,
      drums: false,
    },
    {
      chords: ['Dm', 'Am', 'F', 'G'],
      tune: ['F5 - - - - - E5 - D5 - - - - - A4 -', 'C5 - - - - - - - E5 - - - A4 - - -', 'A4 - - - C5 - - - F5 - - - E5 - - -', 'D5 - - - - - B4 - G4 - - - - - - -'],
      bass: true,
      drums: false,
    },
    {
      chords: ['Am', 'Em', 'F', 'C'],
      tune: ['E5 - - - - - D5 - C5 - - - - - A4 -', 'B4 - - - - - - - G4 - - - B4 - - -', 'C5 - - - - - A4 - F4 - - - A4 - C5 -', 'E5 - - - D5 - - - C5 - - - - - . .'],
      bass: true,
      drums: false,
    },
    { chords: ['Dm', 'Am', 'F', 'G'], bass: true, drums: false },
  ],
})

const threeAm = build({
  id: 'three-am',
  name: '3 am',
  mood: 'very slow, empty',
  bpm: 60,
  sound: 'soft',
  arp: [0, 2, 4, 2], // four keys to the bar, lots of air
  arpEvery: 4,
  arpLen: 6,
  bass: ROOT_ONLY,
  bassLen: 16,
  kick: [],
  snare: [],
  hat: [],
  loopSection: 1,
  sections: [
    { chords: ['Am', 'F', 'Dm', 'Em'], bass: false, drums: false },
    {
      chords: ['Am', 'F', 'Dm', 'Em'],
      tune: ['E5 - - - - - - - - - - - C5 - - -', 'A4 - - - - - - - - - - - - - - -', 'F4 - - - - - - - A4 - - - - - - -', 'B4 - - - - - - - - - - - G4 - - -'],
      bass: true,
      drums: false,
    },
    { chords: ['Am', 'F', 'Dm', 'Em'], bass: true, drums: false },
    {
      chords: ['F', 'C', 'Dm', 'Em'],
      tune: ['C5 - - - - - - - A4 - - - - - - -', 'G4 - - - - - - - - - - - E5 - - -', 'D5 - - - - - - - - - - - F4 - - -', 'G4 - - - - - - - B4 - - - - - - -'],
      bass: true,
      drums: false,
    },
  ],
})

const nfoScroll = build({
  id: 'nfo-scroll',
  name: 'nfo scroll',
  mood: 'calm, warm',
  bpm: 92,
  sound: 'soft',
  arp: [0, 1, 2, 3, 2, 1, 2, 1],
  arpEvery: 2,
  arpLen: 2,
  bass: [0, -1, -1, -1, -1, -1, 0, -1, 7, -1, -1, -1, -1, -1, -1, -1], // root, then the fifth: a slow sway
  bassLen: 6,
  kick: [],
  snare: [],
  hat: [4, 12], // a soft tick on two and four
  loopSection: 1,
  sections: [
    { chords: ['F', 'C', 'G', 'Am'], bass: false, drums: false },
    {
      chords: ['F', 'C', 'G', 'Am'],
      tune: ['A4 - - - C5 - - - F5 - - - E5 - C5 -', 'E5 - - - - - G4 - C5 - - - - - - -', 'D5 - - - B4 - - - G4 - - - B4 - D5 -', 'C5 - - - - - - - A4 - - - - - . .'],
      bass: true,
      drums: true,
    },
    {
      chords: ['F', 'C', 'Dm', 'G'],
      tune: ['C5 - - A4 - - C5 - F5 - - - - - E5 -', 'G5 - - - E5 - - - C5 - - - E5 - - -', 'F5 - - - D5 - - - A4 - - - D5 - F5 -', 'D5 - - - - - - - B4 - - - - - - -'],
      bass: true,
      drums: true,
    },
    { chords: ['F', 'C', 'G', 'Am'], bass: true, drums: true },
  ],
})

const keygen = build({
  id: 'keygen',
  name: 'keygen.exe',
  mood: 'fast, classic',
  bpm: 126,
  sound: 'chip',
  arp: [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 4, 3, 2, 1, 2, 1],
  arpEvery: 1,
  arpLen: 1,
  bass: [0, -1, 0, -1, 12, -1, 0, -1, 0, -1, 12, -1, 0, -1, 12, -1],
  bassLen: 2,
  kick: [0, 6, 8, 14],
  snare: [4, 12],
  hat: [2, 6, 10, 14, 15],
  loopSection: 1,
  sections: [
    { chords: ['Am', 'F', 'C', 'G'], bass: false, drums: false },
    { chords: ['Am', 'F', 'C', 'G'], bass: true, drums: true },
    {
      chords: ['Am', 'F', 'C', 'G'],
      tune: ['E5 - - C5 - - A4 - B4 - C5 - E5 - - -', 'F5 - - E5 - - C5 - A4 - - - C5 - D5 -', 'E5 - - G5 - - E5 - D5 - C5 - D5 - E5 -', 'D5 - - B4 - - G4 - B4 - D5 - - - . .'],
      bass: true,
      drums: true,
    },
    {
      chords: ['Am', 'F', 'G', 'Em'],
      tune: ['A5 - G5 - E5 - - - C5 - E5 - A5 - G5 -', 'F5 - - - A5 - - G5 - - F5 - E5 - C5 -', 'D5 - - G5 - - B5 - - A5 - G5 - D5 - -', 'E5 - - - B4 - - - E5 - G5 - B5 - - -'],
      bass: true,
      drums: true,
    },
    { chords: ['Am', 'F', 'G', 'Em'], bass: true, drums: false },
  ],
})

/** in the order of the list: calmest first */
export const TRACKS: Track[] = [lastPage, threeAm, nfoScroll, keygen]
export const trackOf = (id: string) => TRACKS.find((t) => t.id === id) ?? TRACKS[0]
/** which step plays after this one */
export const nextStep = (t: Track, at: number) => (at + 1 < t.steps.length ? at + 1 : t.loopFrom)
export const stepSeconds = (t: Track) => 60 / t.bpm / 4
