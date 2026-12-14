// A damaged upload gets a message, never a thrown error the page swallows.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PLAYABLE } from '@/content/curriculum'
import { checkUpload } from '@/lib/upload'
import type { Step } from '@/content/types'

type Upload = Extract<Step, { kind: 'upload' }>

const damaged = (bin: Uint8Array): Uint8Array[] => {
  const farHeader = bin.slice(0, 0x400)
  new DataView(farHeader.buffer).setUint32(0x3c, 0x7fff0000, true)
  return [new Uint8Array(0), new Uint8Array([0x4d, 0x5a]), bin.slice(0, 0x200), bin.slice(0, 0x1000), farHeader]
}

describe('upload steps', () => {
  for (const m of PLAYABLE) {
    const steps = m.steps!.filter((s): s is Upload => s.kind === 'upload')
    if (!steps.length || !m.binary) continue
    it(`${m.id} answers a damaged file with a message`, () => {
      const bin = new Uint8Array(readFileSync(`public/bin/${m.binary}`))
      for (const s of steps) for (const f of damaged(bin)) expect(typeof checkUpload(s, f), `${s.title} ${f.length}`).toBe('string')
    })
  }
})
