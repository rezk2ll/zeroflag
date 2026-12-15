// The background music is a list of module files plus a player. The list, the files and the volume curve are checked
// here; the sound is not.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { gainOf } from '@/lib/music'
import { savedMusic } from '@/lib/store'
import { TRACKS, fileOf, neighbour, trackOf } from '@/lib/tracks'

describe('the jukebox', () => {
  it('starts a new visitor on Sleepy Snow, playing from their first click', () => {
    expect(savedMusic()).toEqual({ on: true, volume: 50, track: 'sleepy_snow' })
  })
  it('lists twelve tracks, each once', () => {
    expect(TRACKS.length).toBe(12)
    expect(new Set(TRACKS.map((t) => t.id)).size).toBe(12)
    expect(new Set(TRACKS.map((t) => t.modarchive)).size).toBe(12)
  })
  it('falls back to the first track for a choice it does not know', () => {
    expect(trackOf('keygen_wraith').name).toBe('Keygen Wraith')
    expect(trackOf('last-page').id).toBe('lost_without')
    expect(trackOf('').id).toBe('lost_without')
  })
  it('goes to the next and the previous track, round the ends of the list', () => {
    expect(neighbour('lost_without', 1).id).toBe('sleepy_snow')
    expect(neighbour('sleepy_snow', -1).id).toBe('lost_without')
    expect(neighbour('lost_without', -1).id).toBe('keygen_wraith')
    expect(neighbour('keygen_wraith', 1).id).toBe('lost_without')
    expect(neighbour('gone', 1).id).toBe('sleepy_snow') // an unknown choice counts as the first track
  })
  it('ships exactly the listed files and nothing else', () => {
    const shipped = readdirSync('public/music').filter((f) => f.endsWith('.xm')).sort()
    expect(shipped).toEqual(TRACKS.map((t) => `${t.id}.xm`).sort())
  })
  it.each(TRACKS)('"$name" is the original module, with its title inside', (t) => {
    const file = readFileSync(`public/${fileOf(t)}`)
    expect(file.subarray(0, 17).toString('latin1')).toBe('Extended Module: ')
    expect(file.subarray(17, 37).toString('latin1').replace(/\0/g, '').trim()).toBe(t.name)
    expect(createHash('sha256').update(file).digest('hex').slice(0, 12)).toBe(t.sha256)
  })
  it('has a player to copy from the installed package', () => {
    for (const f of ['chiptune3.worklet.js', 'libopenmpt.worklet.js']) expect(existsSync(`node_modules/chiptune3/${f}`), f).toBe(true)
    expect(JSON.parse(readFileSync('package.json', 'utf8')).scripts.postinstall).toContain('scripts/music-player.mjs')
  })
})

describe('volume', () => {
  it('is silent at 0, rises all the way, and never clips the mix', () => {
    expect(gainOf(0)).toBe(0)
    for (let v = 5; v <= 100; v += 5) expect(gainOf(v)).toBeGreaterThan(gainOf(v - 5))
    expect(gainOf(100)).toBeLessThanOrEqual(0.6)
    expect(gainOf(-20)).toBe(0)
    expect(gainOf(400)).toBe(gainOf(100))
  })
})
