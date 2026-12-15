// Progress lives in the browser (localStorage). No account, no server.
import { useSyncExternalStore } from 'react'

export interface Settings {
  focus: boolean // one thing on screen, no story chatter
  calm: boolean // no animations
  bigText: boolean
  light: boolean // dark is the default, whatever the system says
}

export interface Progress {
  handle: string
  xp: number
  done: Record<string, { at: string; hints: number }>
  /** step the student reached per mission, so "continue" really continues */
  step: Record<string, number>
  streak: { day: string; count: number }
  settings: Settings
  /** background tune: off until the student turns it on */
  music: { on: boolean; volume: number; track: string }
}

const KEY = 'reverse-academy-v1'
const fresh: Progress = {
  handle: '',
  xp: 0,
  done: {},
  step: {},
  streak: { day: '', count: 0 },
  settings: { focus: false, calm: false, bigText: false, light: false },
  music: { on: true, volume: 50, track: 'sleepy_snow' },
}

// older saves kept `true` per finished mission, with no date to sort releases by
function doneOf(v: unknown): Progress['done'] {
  if (!v || typeof v !== 'object') return {}
  return Object.fromEntries(
    Object.entries(v).map(([id, d]) => {
      const o = (d && typeof d === 'object' ? d : {}) as { at?: unknown; hints?: unknown }
      return [id, { at: typeof o.at === 'string' ? o.at : '', hints: typeof o.hints === 'number' ? o.hints : 0 }]
    }),
  )
}

export function parseSave(raw: string): Progress {
  try {
    const p = JSON.parse(raw)
    if (p && typeof p === 'object') return { ...fresh, ...p, done: doneOf(p.done), settings: { ...fresh.settings, ...p.settings }, music: { ...fresh.music, ...p.music } }
  } catch {
    /* a broken save just starts fresh */
  }
  return fresh
}

/** a progress file to keep or carry to another browser */
export const backup = (p: Progress) => JSON.stringify({ app: 'zeroflag', ...p }, null, 1)

/** the progress in a file saved by `backup`, or null for any other file */
export function readBackup(raw: string): Progress | null {
  try {
    const o = JSON.parse(raw)
    if (!o || typeof o !== 'object' || o.app !== 'zeroflag') return null
    if (typeof o.xp !== 'number' || o.xp < 0 || !o.done || typeof o.done !== 'object' || Array.isArray(o.done)) return null
    const { app: _, ...rest } = o
    return parseSave(JSON.stringify(rest))
  } catch {
    return null
  }
}

function load(): Progress {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return parseSave(raw)
  } catch {
    /* storage blocked: start fresh */
  }
  return fresh
}

let state = load()
const subs = new Set<() => void>()

export const savedSettings = () => state.settings
export const savedMusic = () => state.music

function set(next: Progress) {
  state = next
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    /* private mode: progress lasts until the tab closes */
  }
  subs.forEach((f) => f())
}

/** The student's own calendar day, not UTC's: a 9 pm release is still today. */
export const localDay = (d: Date) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n, i) => String(n).padStart(i ? 2 : 4, '0')).join('-')
const today = () => localDay(new Date())
const yesterday = () => {
  const d = new Date()
  d.setDate(d.getDate() - 1)
  return localDay(d)
}

export const actions = {
  setHandle(handle: string) {
    set({ ...state, handle: handle.trim().slice(0, 16) })
  },
  setStep(mission: string, step: number) {
    if (state.step[mission] === step) return
    set({ ...state, step: { ...state.step, [mission]: step } })
  },
  complete(mission: string, xp: number, hints: number) {
    if (state.done[mission]) return
    const t = today()
    const streak =
      state.streak.day === t
        ? state.streak
        : { day: t, count: state.streak.day === yesterday() ? state.streak.count + 1 : 1 }
    set({ ...state, xp: state.xp + xp, done: { ...state.done, [mission]: { at: t, hints } }, streak })
  },
  setting<K extends keyof Settings>(k: K, v: Settings[K]) {
    set({ ...state, settings: { ...state.settings, [k]: v } })
  },
  music(change: Partial<Progress['music']>) {
    set({ ...state, music: { ...state.music, ...change } })
  },
  reset() {
    set({ ...fresh, settings: state.settings, music: state.music })
  },
  // the look and the music belong to this browser, not to the file
  restore(p: Progress) {
    set({ ...p, settings: state.settings, music: state.music })
  },
}

export function useProgress(): Progress {
  return useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => state,
  )
}

export const RANKS = [
  { xp: 0, name: 'Lurker', blurb: 'You read the NFOs. Now you write one.' },
  { xp: 150, name: 'Trial member', blurb: 'The crew is watching your first releases.' },
  { xp: 800, name: 'Patcher', blurb: 'One byte in the right place.' },
  { xp: 2500, name: 'Keygenner', blurb: 'You read the algorithm, you own it.' },
  { xp: 6000, name: 'Unpacker', blurb: 'No shell keeps you out.' },
  { xp: 12000, name: 'Devirtualizer', blurb: 'Their VM is just another program.' },
  { xp: 22000, name: 'Elite', blurb: 'From zero to hero.' },
]

export function rankOf(xp: number) {
  let i = 0
  while (i + 1 < RANKS.length && xp >= RANKS[i + 1].xp) i++
  const next = RANKS[i + 1]
  return { ...RANKS[i], index: i, next, pct: next ? Math.round(((xp - RANKS[i].xp) / (next.xp - RANKS[i].xp)) * 100) : 100 }
}
