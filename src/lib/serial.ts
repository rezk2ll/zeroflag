import type { Step } from '@/content/types'

export function serialMatches(step: Extract<Step, { kind: 'serial' }>, name: string, typed: string): boolean {
  const want = step.serialFor(name)
  const got = typed.trim()
  return step.ignoreCase ? got.toUpperCase() === want.toUpperCase() : got === want
}
