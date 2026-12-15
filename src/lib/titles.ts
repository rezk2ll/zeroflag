// The tab title of every page: the build writes it into each page's HTML, and the app sets it on every navigation.
type ActTitles = { no: number; title: string; missions: { id: string; title: string }[] }[]

export const HOME_TITLE = 'ZeroFlag: learn reverse engineering by cracking real programs'
export const NOT_FOUND_TITLE = 'Not found | ZeroFlag'
export const PAGE_TITLES: Record<string, string> = {
  '/vault': 'The Vault: every practice program | ZeroFlag',
  '/lab': 'The Lab | ZeroFlag',
  '/about': 'Crew rules | ZeroFlag',
}

export const missionTitle = (m: { id: string; title: string }, a: { no: number; title: string }) =>
  `${m.id} ${m.title}: Act ${a.no}, ${a.title} | ZeroFlag`

export function titleFor(pathname: string, acts: ActTitles): string {
  const path = pathname.replace(/\/+$/, '') || '/'
  if (path === '/') return HOME_TITLE
  if (PAGE_TITLES[path]) return PAGE_TITLES[path]
  const id = path.match(/^\/m\/([^/]+)$/)?.[1]
  for (const a of acts) for (const m of a.missions) if (m.id === id) return missionTitle(m, a)
  return NOT_FOUND_TITLE
}
