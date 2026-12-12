// Dev only (never imported by the app): plays a mission in the browser the way a student would, to test the page.
// In the dev server's console:  (await import('/scripts/player.js')).play('c05', [{ file: 'registerme64.exe', patches: [[0x140001023, 'eb']] }])
// uploads: one entry per upload step, in order: { file, patches: [[va, hex]...] } | { url } | { text, name }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const setVal = (el, v) => {
  const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v)
  el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }))
}
const btn = (t) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith(t))
const body = () => document.querySelector('main')?.innerText || document.body.innerText
const raw = () => {
  // code blocks are shown as written (C has "char *p", scripts have "$x"): look at the prose only
  const el = (document.querySelector('main') || document.body).cloneNode(true)
  el.querySelectorAll('pre, code').forEach((p) => p.remove())
  const t = el.textContent
  const m = t.match(/\*\*|(^|\s)\*\S|`|\\`|\$\{/)
  return m ? t.slice(Math.max(0, m.index - 40), m.index + 40) : null
}
async function give(input, bytes, name) {
  const dt = new DataTransfer()
  dt.items.add(new File([bytes], name))
  input.files = dt.files
  input.dispatchEvent(new Event('change', { bubbles: true }))
  await sleep(350)
}
export async function play(id, uploads = []) {
  const { ALL } = await import('/src/content/curriculum.ts')
  const { vaToOffset } = await import('/src/lib/checks.ts')
  const m = ALL.find((x) => x.id === id)
  const out = []
  const handle = JSON.parse(localStorage.getItem('reverse-academy-v1') || '{}').handle || 'recruit'
  location.hash = '#/m/' + id
  await sleep(700)
  document.querySelector('button[aria-label="Go to step 1"]')?.click() // a half-played mission resumes where it stopped
  await sleep(250)
  let up = 0
  for (let i = 0; i < m.steps.length; i++) {
    const s = m.steps[i]
    const h = document.querySelector('h1')?.textContent
    if (h !== s.title) return out.concat(`step ${i + 1}: page shows "${h}", expected "${s.title}"`)
    const r = raw()
    if (r) out.push(`step ${i + 1} raw markup: ${r}`)
    const already = !['chat', 'read'].includes(s.kind) && (btn('Continue') || btn('Release it')) && !(btn('Continue') || btn('Release it')).disabled
    if (already) {
      if (s.kind === 'upload') up++
      out.push(`step ${i + 1}: already done, skipped`)
    } else if (s.kind === 'quiz') {
      const opts = [...document.querySelectorAll('button')].filter((b) => b.className.includes('text-left'))
      if (opts.length !== s.options.length) return out.concat(`step ${i + 1}: ${opts.length} options on the page`)
      opts[(s.answer + 1) % opts.length].click()
      await sleep(120)
      if (!body().includes('Not that one')) out.push(`step ${i + 1}: wrong option gave no miss`)
      if (!btn('Continue')?.disabled && !btn('Release')) out.push(`step ${i + 1}: wrong option unlocked the step`)
      opts[s.answer].click()
      await sleep(120)
      if (!body().includes(s.explain.replace(/`|\*\*/g, '').slice(0, 25))) out.push(`step ${i + 1}: explanation not shown`)
    } else if (s.kind === 'hex') {
      for (const rd of s.rounds) {
        const inp = document.querySelector('main input[type="text"], main input:not([type])')
        if (!inp) return out.concat(`step ${i + 1}: no input for round "${rd.ask}"`)
        setVal(inp, 'zz')
        btn('Check').click()
        await sleep(120)
        setVal(document.querySelector('main input[type="text"], main input:not([type])'), rd.answer)
        btn('Check').click()
        await sleep(250)
      }
    } else if (s.kind === 'checklist') {
      for (const c of document.querySelectorAll('input[type="checkbox"]')) c.click()
    } else if (s.kind === 'table') {
      const sel = [...document.querySelectorAll('select')]
      s.rows.forEach((row, j) => setVal(sel[j], row.answer))
      btn('Check the table').click()
    } else if (s.kind === 'serial') {
      const inputs = [...document.querySelectorAll('input[placeholder="serial"]')]
      const names = s.names.map((n) => (n === '@handle' ? handle : n))
      names.forEach((n, j) => setVal(inputs[j], 'nope'))
      btn('Check serial').click()
      await sleep(120)
      if (!body().includes('refused')) out.push(`step ${i + 1}: wrong serial gave no miss`)
      names.forEach((n, j) => setVal(inputs[j], s.serialFor(n)))
      await sleep(60)
      btn('Check serial').click()
    } else if (s.kind === 'upload') {
      const u = uploads[up++]
      if (!u) return out.concat(`step ${i + 1}: no upload given`)
      let bytes
      let name = u.name || u.file || (u.url || '').split('/').pop()
      if (u.file) {
        bytes = new Uint8Array(await (await fetch('/bin/' + u.file)).arrayBuffer())
        await give(document.querySelector('input[type="file"]'), bytes.slice(), name)
        if (u.patches?.length && !document.querySelector('input[type="file"]')) out.push(`step ${i + 1}: the untouched file was accepted`)
        const miss = body().includes(name + ':')
        if (u.patches?.length && !miss) out.push(`step ${i + 1}: no message for the untouched file`)
        for (const [va, hex] of u.patches || []) {
          const o = va < 0x100000 ? va : vaToOffset(bytes, va)
          hex.match(/../g).forEach((x, k) => (bytes[o + k] = parseInt(x, 16)))
        }
      } else if (u.url) bytes = new Uint8Array(await (await fetch(u.url)).arrayBuffer())
      else bytes = new TextEncoder().encode(u.text)
      const inp = document.querySelector('input[type="file"]')
      if (inp) await give(inp, bytes, name)
    } else if (s.kind !== 'chat' && s.kind !== 'read') return out.concat(`step ${i + 1}: the player cannot do a ${s.kind} step`)
    await sleep(200)
    const go = btn('Continue') || btn('Release it')
    if (!go || go.disabled) {
      const miss = [...document.querySelectorAll('main div')].map((d) => d.innerText).filter((t) => t && t.length < 400).slice(-3).join(' | ')
      return out.concat(`step ${i + 1} (${s.kind} "${s.title}") did not unlock. ${miss}`)
    }
    go.click()
    await sleep(350)
  }
  out.push(body().includes('Released: ' + m.title) ? `released ${id} after ${m.steps.length} steps` : 'no release screen at the end')
  return out
}
