// The debugger's function keys work wherever the student last clicked on the page, as they do in x64dbg.
// Letters, Space and the arrows stay with the debugger box: elsewhere they type, scroll or press buttons.
import { useEffect, type RefObject } from 'react'

type Press = {
  key: string
  target: { tagName: string; isContentEditable?: boolean; closest(sel: string): unknown } | null
}

const KEYS = ['F2', 'F7', 'F8', 'F9']

/** Should a key pressed outside the debugger box still go to the debugger? */
export function reachesDebugger(e: Press) {
  if (!KEYS.includes(e.key)) return false
  const t = e.target
  if (!t) return true
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || t.isContentEditable) return false
  return !t.closest('[role="dialog"]')
}

/**
 * Hands F2, F7, F8 and F9 pressed anywhere on the page to the debugger in `box`, as if they were pressed inside it.
 * Keys pressed inside the box reach it the normal way.
 */
export function usePageKeys(box: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const listen = (e: KeyboardEvent) => {
      const t = e.target instanceof HTMLElement ? e.target : null
      if (!box.current || (t && box.current.contains(t))) return
      if (!reachesDebugger({ key: e.key, target: t })) return
      e.preventDefault()
      box.current.dispatchEvent(new KeyboardEvent('keydown', { key: e.key, ctrlKey: e.ctrlKey, bubbles: true, cancelable: true }))
    }
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  }, [box])
}
