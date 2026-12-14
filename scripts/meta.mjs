// Writes src/content/meta.json: every act and mission without its steps. The pages that only list missions read this,
// so the mission texts and checks load with the mission page instead of with the app. Run after editing a mission's
// title, brief, binary or status (`npm test` fails until you do).
import { writeFileSync } from 'node:fs'
import { createServer } from 'vite'

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' })
try {
  const { ACTS } = await server.ssrLoadModule('/src/content/curriculum.ts')
  writeFileSync(new URL('../src/content/meta.json', import.meta.url), JSON.stringify(ACTS, (k, v) => (k === 'steps' ? undefined : v), 2) + '\n')
  console.log(`${ACTS.reduce((n, a) => n + a.missions.length, 0)} missions listed`)
} finally {
  await server.close()
}
