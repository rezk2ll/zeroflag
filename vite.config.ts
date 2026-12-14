import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vitest/config'

// 'wasm-unsafe-eval' lets the x64 decoder compile its WebAssembly. Inline styles stay allowed because the Radix
// dialog injects a <style> tag to lock page scrolling.
export const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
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

// small fonts would be inlined as data: URLs, which font-src 'self' refuses
export const inlineAsset = (file: string) => (/\.(woff2?|ttf|otf)$/.test(file) ? false : undefined)

export default defineConfig({
  base: './',
  build: { assetsInlineLimit: inlineAsset },
  plugins: [react(), tailwindcss(), csp()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
  test: { include: ['tests/**/*.test.ts'] },
  server: { port: 5199, strictPort: true, host: '127.0.0.1' },
})
