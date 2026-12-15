import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vitest/config'
import { isPe, passwordZip, scramble } from './src/lib/pack.ts'
import { NOT_FOUND_TITLE, PAGE_TITLES, missionTitle } from './src/lib/titles.ts'

// 'wasm-unsafe-eval' lets the x64 decoder compile its WebAssembly. Inline styles stay allowed because the Radix
// dialog injects a <style> tag to lock page scrolling.
export const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self' https://stats.ferjani.dev",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

// build only: the dev server injects inline scripts for hot reload
export const csp = (): Plugin => ({
  name: 'csp',
  apply: 'build',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
    { tag: 'meta', attrs: { name: 'referrer', content: 'no-referrer' }, injectTo: 'head-prepend' },
  ],
})

type Act = { no: number; title: string; era: string; blurb: string; missions: { id: string; title: string; brief: string; skills?: string[] }[] }
export const SITE = 'https://zeroflag.ferjani.dev'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export const outline = (acts: Act[]) =>
  [
    '<main><h1>ZeroFlag: reverse engineering from zero to hero</h1><p>You learn it by cracking things: patch a check, fish a serial, write a keygen, unpack a protector, beat a code VM.</p>',
    ...acts.map(
      (a) =>
        `<section><h2>Act ${a.no}: ${esc(a.title)}</h2><p>${esc(a.era)}. ${esc(a.blurb)}</p><ul>${a.missions.map((m) => `<li>${esc(m.id)} ${esc(m.title)}: ${esc(m.brief)}</li>`).join('')}</ul></section>`,
    ),
    '</main>',
  ].join('')

export interface Page {
  path: string
  title: string
  description: string
  body: string
}

/** every route but the home page, as its own HTML file, so search engines index each mission */
export function pages(acts: Act[]): Page[] {
  const fixed: Page[] = [
    { path: '/vault', title: PAGE_TITLES['/vault'], description: 'Download the Windows practice targets of the ZeroFlag reverse engineering course: crackmes, keygenmes and protectors written for it, with their source.', body: '<main><h1>The Vault</h1><p>Every practice program of the course, as password zips.</p></main>' },
    { path: '/lab', title: PAGE_TITLES['/lab'], description: 'Free practice in the ZeroFlag browser debugger: hex drills and small programs to step through.', body: '<main><h1>The Lab</h1></main>' },
    { path: '/about', title: PAGE_TITLES['/about'], description: 'How the ZeroFlag reverse engineering course works: real targets written for it, tested missions, and your progress kept in your browser.', body: '<main><h1>Crew rules</h1></main>' },
  ]
  const missions = acts.flatMap((a) =>
    a.missions.map((m) => ({
      path: `/m/${m.id}`,
      title: missionTitle(m, a),
      description: `${m.brief} A free reverse engineering lesson from Act ${a.no} (${a.title}) of ZeroFlag.`,
      body: `<main><h1>${esc(m.id)} · ${esc(m.title)}</h1><p>Act ${a.no}: ${esc(a.title)}</p><p>${esc(m.brief)}</p>${m.skills?.length ? `<p>Skills: ${esc(m.skills.join(', '))}</p>` : ''}<p><a href="/">All missions</a></p></main>`,
    })),
  )
  return [...fixed, ...missions]
}

const attr = (s: string) => esc(s).replace(/"/g, '&quot;')

/** the built home page, retitled and refilled for one route */
export const renderPage = (html: string, p: Page) =>
  html
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(p.title)}</title>`)
    .replace(/(<meta name="description" content=")[^"]*/, `$1${attr(p.description)}`)
    .replace(/(<meta property="og:description" content=")[^"]*/, `$1${attr(p.description)}`)
    .replace(/(<meta property="og:title" content=")[^"]*/, `$1${attr(p.title)}`)
    .replace(/(<link rel="canonical" href=")[^"]*/, `$1${SITE}${p.path}`)
    .replace(/(<meta property="og:url" content=")[^"]*/, `$1${SITE}${p.path}`)
    .replace(/<div id="root">[\s\S]*?<\/div>/, `<div id="root">${p.body}</div>`)

/** served by the web server for any path it has no file for; the app then shows its own not-found page */
export const notFoundPage = (home: string) =>
  renderPage(home, { path: '/404', title: NOT_FOUND_TITLE, description: 'There is no page at this address.', body: '<main><h1>Nothing at this address</h1><p><a href="/">All missions</a></p></main>' })
    .replace(/\s*<link rel="canonical"[^>]*>/, '')
    .replace('</title>', '</title>\n    <meta name="robots" content="noindex">')

export const sitemap = (ps: Page[]) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${['/', ...ps.map((p) => p.path)].map((u) => `  <url><loc>${SITE}${u}</loc></url>`).join('\n')}\n</urlset>\n`

// crawlers and link previews that run no script still read the course outline; React replaces it on mount
export const seo = (): Plugin => {
  let out = 'dist'
  const acts = (): Act[] => JSON.parse(readFileSync('src/content/meta.json', 'utf8'))
  return {
    name: 'seo',
    apply: 'build',
    configResolved: (c) => void (out = path.resolve(c.root, c.build.outDir)),
    transformIndexHtml: (html) => html.replace('<div id="root"></div>', `<div id="root">${outline(acts())}</div>`),
    closeBundle: () => {
      const home = readFileSync(path.join(out, 'index.html'), 'utf8')
      const ps = pages(acts())
      for (const p of ps) {
        mkdirSync(path.dirname(path.join(out, `${p.path}.html`)), { recursive: true })
        writeFileSync(path.join(out, `${p.path}.html`), renderPage(home, p))
      }
      writeFileSync(path.join(out, 'sitemap.xml'), sitemap(ps))
      writeFileSync(path.join(out, '404.html'), notFoundPage(home))
    },
  }
}

/** in the built bin/, every Windows binary becomes a password zip to download and a scrambled copy for the debugger */
export function packBin(dir: string) {
  for (const file of readdirSync(dir).filter(isPe)) {
    const data = new Uint8Array(readFileSync(path.join(dir, file)))
    writeFileSync(path.join(dir, `${file}.zip`), passwordZip(file, data))
    writeFileSync(path.join(dir, `${file}.x`), scramble(data))
    rmSync(path.join(dir, file))
  }
}

export const pack = (): Plugin => {
  let out = 'dist'
  return {
    name: 'pack',
    apply: 'build',
    configResolved: (c) => void (out = path.resolve(c.root, c.build.outDir)),
    closeBundle: () => packBin(path.join(out, 'bin')),
  }
}

// small fonts would be inlined as data: URLs, which font-src 'self' refuses
export const inlineAsset = (file: string) => (/\.(woff2?|ttf|otf)$/.test(file) ? false : undefined)

export default defineConfig({
  base: '/',
  build: { assetsInlineLimit: inlineAsset },
  plugins: [react(), tailwindcss(), csp(), seo(), pack()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
  test: { include: ['tests/**/*.test.ts'] },
  server: { port: 5199, strictPort: true, host: '127.0.0.1' },
})
