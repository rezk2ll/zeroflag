// Visit counts go to the self-hosted Umami, and the page's CSP lets them through.
import { describe, expect, it } from 'vitest'
import { payload, STATS_HOST } from '@/lib/stats'
import { CSP } from '../vite.config'

const page = {
  location: { hostname: 'zeroflag.ferjani.dev', hash: '#/m/b01' },
  navigator: { language: 'en-GB' },
  screen: { width: 1920, height: 1080 },
  document: { referrer: 'https://news.ycombinator.com/', title: 'ZeroFlag' },
} as unknown as Window

describe('stats', () => {
  it('reports the hash route as the page, so each mission counts on its own', () => {
    const p = payload(undefined, undefined, page).payload
    expect(p.url).toBe('/m/b01')
    expect(p).not.toHaveProperty('name')
  })
  it('names an event and carries its data', () => {
    expect(payload('done', { mission: 'b01', hints: 0 }, page).payload).toMatchObject({ name: 'done', data: { mission: 'b01', hints: 0 } })
  })
  it('is allowed by connect-src', () => {
    expect(CSP).toContain(`connect-src 'self' ${STATS_HOST}`)
  })
})
