// The Vault page lists vault.json, so it must match the targets actually served from public/bin.
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import vault from '@/content/vault.json'

describe('vault', () => {
  it('lists every served target with its size and hash', () => {
    const served = readdirSync('public/bin')
      .filter((f) => /\.(exe|dll|sys)$/.test(f))
      .sort()
      .map((file) => {
        const data = readFileSync(`public/bin/${file}`)
        return { file, size: data.length, sha256: createHash('sha256').update(data).digest('hex') }
      })
    expect(vault).toEqual(served)
  })
})
