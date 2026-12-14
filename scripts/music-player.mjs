// The music player is libopenmpt compiled to WebAssembly, run in an audio worklet. A worklet is loaded by URL,
// not bundled, so its two files are copied from the chiptune3 package to where the page can fetch them.
import { copyFileSync, mkdirSync } from 'node:fs'

const to = new URL('../public/music/player/', import.meta.url)
mkdirSync(to, { recursive: true })
for (const f of ['chiptune3.worklet.js', 'libopenmpt.worklet.js', 'LICENSE']) copyFileSync(new URL(`../node_modules/chiptune3/${f}`, import.meta.url), new URL(f, to))
console.log('public/music/player written')
