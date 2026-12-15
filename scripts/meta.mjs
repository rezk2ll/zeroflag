// Writes src/content/meta.json: every act and mission without its steps. The pages that only list missions read this,
// so the mission texts and checks load with the mission page instead of with the app. Also writes files.json, the file
// under missions/ that holds each mission, so a mission page loads that one file. Run after editing a mission's
// title, brief, binary or status, or after adding a mission (`npm test` fails until you do).
import { readdirSync, writeFileSync } from 'node:fs'
import { createServer } from 'vite'

const out = (name) => new URL(`../src/content/${name}`, import.meta.url)
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' })
try {
  const { ACTS } = await server.ssrLoadModule('/src/content/curriculum.ts')
  const { missionsOf } = await server.ssrLoadModule('/src/content/load.ts')
  writeFileSync(out('meta.json'), JSON.stringify(ACTS, (k, v) => (k === 'steps' ? undefined : v), 2) + '\n')
  const files = {}
  for (const f of readdirSync(out('missions')).filter((f) => f.endsWith('.ts')).sort()) {
    for (const m of missionsOf(await server.ssrLoadModule(`/src/content/missions/${f}`))) files[m.id] = f.slice(0, -3)
  }
  writeFileSync(out('files.json'), JSON.stringify(files, null, 2) + '\n')
  console.log(`${ACTS.reduce((n, a) => n + a.missions.length, 0)} missions listed, ${Object.keys(files).length} files mapped`)
} finally {
  await server.close()
}
