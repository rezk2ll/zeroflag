import type { SimProgram, SimState } from '@/lib/sim'

export type Speaker = 'kestrel' | 'mov_eax' | 'patchwork' | 'you'

export interface ChatLine {
  who: Speaker
  text: string
}

export type Step =
  | { kind: 'chat'; title: string; lines: ChatLine[] }
  | { kind: 'read'; title: string; body: string; tldr?: string }
  | { kind: 'quiz'; title: string; question: string; options: string[]; answer: number; explain: string }
  | { kind: 'hex'; title: string; intro: string; rounds: { ask: string; answer: string; hint: string }[] }
  | {
      kind: 'debug'
      title: string
      intro: string
      program: SimProgram
      /** the task, shown above the debugger */
      task: string
      /** true when the student did it; gets the final state and the (maybe patched) program */
      goal: (s: SimState, p: SimProgram) => boolean
      /** may the student change the code? */
      canPatch?: boolean
      /** asked after the run, when the goal is a number the student has to read off */
      ask?: { question: string; answer: string }
      pseudo?: string
      hints: string[]
      win: string
    }
  | { kind: 'checklist'; title: string; intro: string; items: string[] }
  | {
      kind: 'upload'
      title: string
      intro: string
      accept: string
      /** returns null when right, or a message that helps */
      check: (bytes: Uint8Array) => string | null
      hints: string[]
      win: string
    }
  | {
      kind: 'serial'
      title: string
      intro: string
      /** names the student must produce serials for; '@handle' means their own handle */
      names: string[]
      serialFor: (name: string) => string
      hints: string[]
      win: string
    }

export interface Mission {
  id: string
  title: string
  /** the fictional program and its vendor */
  target?: string
  /** file in /bin */
  binary?: string
  minutes: number
  xp: number
  skills: string[]
  brief: string
  status: 'playable' | 'soon'
  steps?: Step[]
}

export interface Act {
  id: string
  no: number
  title: string
  era: string
  blurb: string
  missions: Mission[]
}
