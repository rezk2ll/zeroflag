// The built site serves each Windows target as a password zip and a scrambled copy, never as a bare executable.
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { crc32, isPe, openPasswordZip, passwordZip, scramble } from '@/lib/pack'
import { packBin } from '../vite.config'

const exe = new Uint8Array(readFileSync('public/bin/keygenme64.exe'))

describe('packed targets', () => {
  it('computes the standard CRC-32', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
  })
  it('zips a target that opens with the password and only with it', () => {
    const zip = passwordZip('keygenme64.exe', exe)
    expect(openPasswordZip(zip)).toEqual(exe)
    expect(openPasswordZip(zip, 'infected')).toBeNull()
  })
  it('scrambles away the MZ header, and unscrambles back', () => {
    const x = scramble(exe)
    expect([x[0], x[1]]).not.toEqual([0x4d, 0x5a])
    expect(scramble(x)).toEqual(exe)
  })
  it('replaces every Windows binary in bin/ and leaves the other files', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'bin-'))
    writeFileSync(path.join(dir, 'keygenme64.exe'), exe)
    writeFileSync(path.join(dir, 'notes.txt'), 'hi')
    packBin(dir)
    expect(readdirSync(dir).sort()).toEqual(['keygenme64.exe.x', 'keygenme64.exe.zip', 'notes.txt'])
    expect(readdirSync(dir).some(isPe)).toBe(false)
  })
})
