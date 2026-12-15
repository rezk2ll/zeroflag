import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vitest/config'
import { isPe, passwordZip, scramble } from './src/lib/pack.ts'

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

type Act = { no: number; title: string; era: string; blurb: string; missions: { id: string; title: string; brief: string }[] }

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

// crawlers and link previews that run no script still read the course outline; React replaces it on mount
export const seo = (): Plugin => ({
  name: 'seo',
  apply: 'build',
  transformIndexHtml: (html) =>
    html.replace('<div id="root"></div>', `<div id="root">${outline(JSON.parse(readFileSync('src/content/meta.json', 'utf8')))}</div>`),
})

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
  base: './',
  build: { assetsInlineLimit: inlineAsset },
  plugins: [react(), tailwindcss(), csp(), seo(), pack()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
  test: { include: ['tests/**/*.test.ts'] },
  server: { port: 5199, strictPort: true, host: '127.0.0.1' },
})
