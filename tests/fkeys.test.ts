// Which keys pressed outside the debugger box still drive the debugger.
import { describe, expect, it } from 'vitest'
import { reachesDebugger } from '@/lib/fkeys'

const on = (tagName: string, extra: { isContentEditable?: boolean; inDialog?: boolean } = {}) => ({
  tagName,
  isContentEditable: extra.isContentEditable,
  closest: () => (extra.inDialog ? {} : null),
})

describe('debugger keys pressed elsewhere on the page', () => {
  it('lets the function keys through from the page body, a button or plain text', () => {
    for (const key of ['F2', 'F7', 'F8', 'F9']) for (const tag of ['BODY', 'BUTTON', 'P', 'DIV']) expect(reachesDebugger({ key, target: on(tag) }), `${key} on ${tag}`).toBe(true)
    expect(reachesDebugger({ key: 'F8', target: null })).toBe(true)
  })
  it('keeps Space, the arrows and letters for the page', () => {
    for (const key of [' ', 'ArrowDown', 'ArrowUp', 'f', 'Enter', 'F5', 'F12']) expect(reachesDebugger({ key, target: on('BODY') }), key).toBe(false)
  })
  it('stays out of text boxes, the track list and dialogs', () => {
    for (const tag of ['INPUT', 'TEXTAREA', 'SELECT']) expect(reachesDebugger({ key: 'F8', target: on(tag) }), tag).toBe(false)
    expect(reachesDebugger({ key: 'F8', target: on('DIV', { isContentEditable: true }) })).toBe(false)
    expect(reachesDebugger({ key: 'F9', target: on('BUTTON', { inDialog: true }) })).toBe(false)
  })
})
