// iced-x86 ships a Node-only loader (it reads its .wasm with fs). This writes a copy that works in the browser too:
// same code, ES module exports, and an initIced(bytes) function in place of the fs read.
import { readFileSync, writeFileSync } from 'node:fs'

const src = readFileSync(new URL('../node_modules/iced-x86/iced_x86.js', import.meta.url), 'utf8')
const cut = src.lastIndexOf('const wasmPath')
if (cut < 0) throw new Error('iced-x86 changed its loader: update scripts/iced-web.mjs')
let out = src.slice(0, cut).replace(/^exports\.(\w+) = (\w+);$/gm, (_, a, b) => (a === b ? `export { ${a} };` : `export { ${b} as ${a} };`))
if (/^exports\./m.test(out) || /\brequire\(/.test(out.replace(/^\s*\*.*$/gm, ''))) throw new Error('iced-x86: unexpected CommonJS left over')
out += `let wasm;
let ready;
/** Load the WebAssembly part once. Pass the bytes of iced_x86_bg.wasm. */
export function initIced(bytes) {
    ready ??= WebAssembly.instantiate(bytes, __wbg_get_imports()).then(({ instance }) => {
        wasm = instance.exports;
        wasm.__wbindgen_start();
    });
    return ready;
}
`
writeFileSync(new URL('../src/vendor/iced_x86.js', import.meta.url), out)
console.log('src/vendor/iced_x86.js written')
