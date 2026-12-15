// Background music: plays the tracker modules of tracks.ts with libopenmpt, which runs in an audio worklet
// (scripts/music-player.mjs puts its files in public/music/player). A track loops until another is chosen.
// Browsers only let sound start after a click or a key press, so a saved "on" waits for the first one.
import { fileOf, trackOf, type Track } from '@/lib/tracks'

export interface MusicSettings {
  on: boolean
  /** 0 to 100 */
  volume: number
  /** id of a track in tracks.ts */
  track: string
}

let ctx: AudioContext | null = null
let master: GainNode | null = null
let node: AudioWorkletNode | null = null
let booting: Promise<void> | null = null
let playing = '' // id of the track the worklet holds
let want: MusicSettings = { on: false, volume: 50, track: trackOf('').id }
let waiting = false
const files = new Map<string, Promise<ArrayBuffer>>()

/** slider position to gain: squared, because ears hear loudness in ratios */
export const gainOf = (volume: number) => (Math.min(100, Math.max(0, volume)) / 100) ** 2 * 0.6

const url = (path: string) => new URL(import.meta.env.BASE_URL + path, location.origin).href

function bytes(t: Track) {
  let got = files.get(t.id)
  if (!got) {
    got = fetch(url(fileOf(t))).then((r) => {
      if (!r.ok) throw new Error(`music: ${fileOf(t)} answered ${r.status}`)
      return r.arrayBuffer()
    })
    got.catch(() => files.delete(t.id)) // a failed download may be tried again
    files.set(t.id, got)
  }
  return got
}

function boot() {
  booting ??= (async () => {
    ctx = new AudioContext()
    master = ctx.createGain()
    master.gain.value = gainOf(want.volume)
    master.connect(ctx.destination)
    await ctx.audioWorklet.addModule(url('music/player/chiptune3.worklet.js'))
    node = new AudioWorkletNode(ctx, 'libopenmpt-processor', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] })
    node.port.postMessage({ cmd: 'config', val: { repeatCount: -1, stereoSeparation: 100, interpolationFilter: 0 } })
    node.connect(master)
  })()
  return booting
}

let busy: Promise<void> = Promise.resolve()

/** Brings the player in line with `want`. Calls queue up, so two changes in a row never load a track twice. */
function start() {
  busy = busy.then(async () => {
    try {
      await boot()
      const t = trackOf(want.track)
      if (playing !== t.id) {
        const data = await bytes(t)
        node!.port.postMessage({ cmd: 'play', val: data.slice(0) }) // a copy: the worklet takes the buffer it is sent
        playing = t.id
      }
      if (want.on) await ctx!.resume()
      else await ctx!.suspend()
    } catch (e) {
      console.error(e)
    }
  })
  return busy
}

function onGesture() {
  waiting = false
  window.removeEventListener('pointerdown', onGesture)
  window.removeEventListener('keydown', onGesture)
  if (want.on) void start()
}

/** call with the saved settings at load and after every change. `fromClick`: the change came from the student's own click */
export function applyMusic(s: MusicSettings, fromClick = false) {
  want = s
  if (master && ctx) master.gain.setTargetAtTime(gainOf(s.volume), ctx.currentTime, 0.03)
  if (!s.on) {
    if (ctx) void ctx.suspend()
    return
  }
  if (ctx || fromClick) return void start()
  if (!waiting) {
    waiting = true
    window.addEventListener('pointerdown', onGesture)
    window.addEventListener('keydown', onGesture)
  }
}
