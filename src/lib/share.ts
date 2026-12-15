import { ACTS } from '@/content/acts'

export const SITE = 'https://zeroflag.ferjani.dev'

/** the act a mission closes: its last playable mission */
export function actClosedBy(id: string) {
  return ACTS.find((a) => a.missions.filter((m) => m.status === 'playable').at(-1)?.id === id)
}

export const shareText = (act: { no: number; title: string }) =>
  `I cracked Act ${act.no} of ZeroFlag (${act.title.toLowerCase()}): a free reverse engineering course where you learn by cracking programs.`

export function shareLinks(text: string, url = SITE) {
  const t = encodeURIComponent(text)
  const u = encodeURIComponent(url)
  return [
    { to: 'x', label: 'X', href: `https://x.com/intent/post?text=${t}&url=${u}` },
    { to: 'reddit', label: 'Reddit', href: `https://www.reddit.com/submit?url=${u}&title=${t}` },
    { to: 'linkedin', label: 'LinkedIn', href: `https://www.linkedin.com/sharing/share-offsite/?url=${u}` },
  ]
}
