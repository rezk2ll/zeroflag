// Lists public/bin into src/content/vault.json (name, size, sha256). Run after adding or rebuilding a target.
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'

const dir = new URL('../public/bin/', import.meta.url)
const files = readdirSync(dir)
  .filter((f) => /\.(exe|dll|sys)$/.test(f))
  .sort()
  .map((file) => {
    const data = readFileSync(new URL(file, dir))
    return { file, size: data.length, sha256: createHash('sha256').update(data).digest('hex') }
  })
writeFileSync(new URL('../src/content/vault.json', import.meta.url), JSON.stringify(files, null, 2) + '\n')
console.log(`${files.length} targets listed`)
