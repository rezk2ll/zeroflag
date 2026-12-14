// Toggling focus mode never moves the student onto a different step.
import { describe, expect, it } from 'vitest'
import { findMission } from '@/content/curriculum'
import { shownPos, shownSteps, stepMark } from '@/lib/stepnav'

describe('step positions', () => {
  const steps = findMission('c05')!.steps!
  const hex = steps.findIndex((s) => s.kind === 'hex')

  it('keep the same step with focus mode on or off', () => {
    for (const focus of [false, true]) {
      const shown = shownSteps(steps, focus)
      expect(shown[shownPos(shown, hex)], `focus ${focus}`).toBe(hex)
    }
  })

  it('hide only chat steps in focus mode', () => {
    expect(shownSteps(steps, true).every((j) => steps[j].kind !== 'chat')).toBe(true)
    expect(shownSteps(steps, false)).toHaveLength(steps.length)
  })

  it('resolve a hidden chat step to the next shown step', () => {
    const chat = steps.findIndex((s) => s.kind === 'chat')
    const shown = shownSteps(steps, true)
    expect(shown[shownPos(shown, chat)]).toBe(steps.findIndex((s, j) => j > chat && s.kind !== 'chat'))
  })
})

describe('stepMark', () => {
  it('marks the current step, finished ones, and the rest', () => {
    expect(stepMark(2, 2, 2, false)).toBe('now')
    expect(stepMark(1, 2, 2, false)).toBe('done')
    expect(stepMark(3, 2, 2, false)).toBe('todo')
  })
  it('keeps later steps finished after going back', () => {
    expect(stepMark(4, 1, 5, false)).toBe('done')
  })
  it('shows every step finished on a replay', () => {
    expect(stepMark(7, 0, 0, true)).toBe('done')
  })
})
