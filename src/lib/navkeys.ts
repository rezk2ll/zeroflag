export const NAV = [
  { to: '/', label: 'Missions', key: 'm' },
  { to: '/vault', label: 'Vault', key: 'v' },
  { to: '/lab', label: 'Lab', key: 'l' },
  { to: '/about', label: 'Rules', key: 'r' },
]

type Press = {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
  target: { tagName: string; isContentEditable?: boolean; closest(sel: string): unknown } | null
}

/** Off inside a mission: a stray letter there would throw away the step in progress. */
export const keysOn = (path: string) => !path.startsWith('/m/')

export function navTarget(e: Press, path: string): string | null {
  if (!keysOn(path) || e.ctrlKey || e.metaKey || e.altKey || !e.target) return null
  const t = e.target
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || t.isContentEditable) return null
  // debuggers and anything else that reads the keyboard itself
  if (t.closest('[data-keys], [role="dialog"]')) return null
  return NAV.find((n) => n.key === e.key.toLowerCase())?.to ?? null
}
