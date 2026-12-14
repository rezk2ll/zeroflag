import type { Step } from '@/content/types'

// Positions are indices into the full step list. Focus mode only hides the chat steps, it never renumbers.
export const shownSteps = (steps: Step[], focus: boolean): number[] => steps.flatMap((s, j) => (focus && s.kind === 'chat' ? [] : [j]))

/** where step i sits among the shown steps; a hidden step resolves to the next shown one */
export function shownPos(shown: number[], i: number): number {
  const found = shown.findIndex((j) => j >= i)
  return found < 0 ? shown.length - 1 : found
}

/** going back never relocks the steps already reached */
export function stepMark(j: number, current: number, reached: number, replay: boolean): 'now' | 'done' | 'todo' {
  if (j === current) return 'now'
  return j < reached || replay ? 'done' : 'todo'
}
