import type { SimProgram, SimState } from '@/lib/sim'

export type Speaker = 'kestrel' | 'mov_eax' | 'patchwork' | 'you'

export interface ChatLine {
  who: Speaker
  text: string
}

/** what a run of a real program in the browser CPU did */
export interface Run64 {
  status: 'paused' | 'exited' | 'crashed'
  /** texts of the message boxes, in order */
  boxes: string[]
  exitCode: number
  patched: boolean
  hasFiles: boolean
  /** the files next to the program when the run started */
  before: Record<string, Uint8Array>
  /** what the program painted in its window */
  drawn: string[]
  /** the items of each list box, in the order the program made them */
  lists: string[][]
  /** the title bar of the first window the program made */
  title: string
}

export type Step =
  | { kind: 'chat'; title: string; lines: ChatLine[] }
  | { kind: 'read'; title: string; body: string; tldr?: string }
  | { kind: 'quiz'; title: string; question: string; options: string[]; answer: number; explain: string }
  | { kind: 'hex'; title: string; intro: string; rounds: { ask: string; answer: string; hint: string }[]; win?: string }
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
  | {
      kind: 'debug64'
      title: string
      intro: string
      task: string
      /** file in /bin, and the function to run: where it starts and the range to show */
      binary: string
      start: number
      view: [number, number]
      /** a second stretch of code shown under the first, such as an empty corner to write into */
      cave?: [number, number]
      /** shows a memory dump tab opened at this address; with canPatch its bytes can be edited */
      dump?: number
      canPatch?: boolean
      /** the program's folder at the first start */
      files?: Record<string, number[]>
      canFiles?: boolean
      /** text boxes of the program's window, by control id */
      fields?: { id: number; label: string }[]
      /** buttons pressed, in order, once the program's window is up */
      clicks?: { id: number; type?: Record<number, string> }[]
      /** solving it here does not stand in for the hand-in: part of the crack needs x64dbg */
      practice?: boolean
      goal: (r: Run64) => boolean
      hints: string[]
      win: string
    }
  | {
      /** pick the right option for every row; used to fill in what you found on your own machine */
      kind: 'table'
      title: string
      intro: string
      /** heading of the left column */
      label: string
      rows: { label: string; answer: string }[]
      options: string[]
      hints: string[]
      win: string
    }
  /** skip: label of a way past the setup for those who go on in the browser */
  | { kind: 'checklist'; title: string; intro: string; items: string[]; skip?: string }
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
      /** patch a Vault file by offset in a hex editor in the page; judged by the same check as the hand-in */
      kind: 'hexedit'
      title: string
      intro: string
      task: string
      binary: string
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
      /** only when the target itself compares without case */
      ignoreCase?: boolean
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
  /** more files in /bin that the mission needs (licence files, crew tools) */
  extras?: string[]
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
