// Anonymous visit counts for the built site, sent to the self-hosted Umami at stats.ferjani.dev: no cookie,
// no script from another origin, nothing from the saved progress beyond mission ids and step numbers.
export const STATS_HOST = 'https://stats.ferjani.dev'
const WEBSITE = 'e528b225-ee32-4baf-af91-96f1122b27f2'

type Page = Pick<Window, 'location' | 'navigator' | 'screen' | 'document'>

export function payload(name: string | undefined, data: Record<string, string | number> | undefined, w: Page) {
  return {
    type: 'event',
    payload: {
      website: WEBSITE,
      hostname: w.location.hostname,
      url: w.location.hash.slice(1) || '/',
      language: w.navigator.language,
      screen: `${w.screen.width}x${w.screen.height}`,
      referrer: w.document.referrer,
      title: w.document.title,
      ...(name && { name, data }),
    },
  }
}

/** a page view without a name, an event with one */
export function track(name?: string, data?: Record<string, string | number>) {
  if (!import.meta.env.PROD || navigator.doNotTrack === '1') return
  fetch(`${STATS_HOST}/api/send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload(name, data, window)),
    keepalive: true,
  }).catch(() => {})
}
