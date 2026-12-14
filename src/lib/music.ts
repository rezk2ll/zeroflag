// Plays the tunes of song.ts with the Web Audio API. Soft tunes: triangle waves, a sine bass, an echo on the melody.
// Chip tunes: square waves and noise drums, like an old tracker.
// Browsers only let sound start after a click or a key press, so a saved "on" waits for the first one.
import { hertz, nextStep, stepSeconds, trackOf, type Note, type Track } from '@/lib/song'

export interface MusicSettings {
  on: boolean
  /** 0 to 100 */
  volume: number
  /** id of a tune in song.ts */
  track: string
}

const LOOKAHEAD = 0.25 // seconds of notes kept scheduled ahead of the clock
const TICK = 60 // ms between top-ups
/** loudness of each voice before the master volume */
const MIX = {
  soft: { lead: 0.2, arp: 0.085, bass: 0.22, kick: 0.25, snare: 0.08, hat: 0.025 },
  chip: { lead: 0.13, arp: 0.045, bass: 0.28, kick: 0.45, snare: 0.18, hat: 0.06 },
}
const ECHO = { steps: 3, feedback: 0.38, level: 0.32 } // the melody comes back three steps later, quieter each time

let ctx: AudioContext | null = null
let master: GainNode | null = null
let echo: DelayNode | null = null
let noise: AudioBuffer | null = null
let timer: ReturnType<typeof setInterval> | null = null
let track: Track = trackOf('')
let step = 0
let due = 0
let want: MusicSettings = { on: false, volume: 50, track: track.id }
let waiting = false

/** slider position to gain: squared, because ears hear loudness in ratios */
export const gainOf = (volume: number) => (Math.min(100, Math.max(0, volume)) / 100) ** 2 * 0.6

/** one note: fades in, holds, fades out over `tail` seconds past its end */
function tone(type: OscillatorType, freq: number, at: number, length: number, peak: number, attack: number, tail: number, echoed = false, glideTo?: number) {
  const osc = ctx!.createOscillator()
  const env = ctx!.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, at)
  if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, at + length)
  env.gain.setValueAtTime(0, at)
  env.gain.linearRampToValueAtTime(peak, at + attack)
  env.gain.setValueAtTime(peak, at + Math.max(attack, length * 0.5))
  env.gain.linearRampToValueAtTime(0, at + length + tail)
  osc.connect(env).connect(master!)
  if (echoed) env.connect(echo!)
  osc.start(at)
  osc.stop(at + length + tail + 0.02)
}

function hiss(at: number, length: number, peak: number, above: number) {
  const src = ctx!.createBufferSource()
  const filter = ctx!.createBiquadFilter()
  const env = ctx!.createGain()
  src.buffer = noise
  filter.type = 'highpass'
  filter.frequency.value = above
  env.gain.setValueAtTime(peak, at)
  env.gain.exponentialRampToValueAtTime(0.001, at + length)
  src.connect(filter).connect(env).connect(master!)
  src.start(at, Math.random() * 0.5)
  src.stop(at + length + 0.02)
}

function play(n: Note, at: number) {
  const length = n.len * stepSeconds(track)
  const soft = track.sound === 'soft'
  const mix = MIX[track.sound]
  const hz = hertz(n.midi)
  if (n.ch === 'lead') {
    if (soft) tone('triangle', hz, at, length, mix.lead, 0.04, 0.3, true)
    else tone('square', hz, at, length * 0.9, mix.lead, 0.005, 0.03)
  } else if (n.ch === 'arp') {
    if (soft) tone('triangle', hz, at, length, mix.arp, 0.015, 0.25)
    else tone('square', hz, at, length * 0.8, mix.arp, 0.005, 0.01)
  } else if (n.ch === 'bass') {
    if (soft) tone('sine', hz, at, length, mix.bass, 0.08, 0.2)
    else tone('triangle', hz, at, length * 0.9, mix.bass, 0.005, 0.02)
  } else if (n.ch === 'kick') tone('sine', 150, at, 0.12, mix.kick, 0.003, 0.01, false, 40)
  else if (n.ch === 'snare') hiss(at, 0.11, mix.snare, 1200)
  else hiss(at, 0.03, mix.hat, 7000)
}

function topUp() {
  if (!ctx) return
  if (due < ctx.currentTime) due = ctx.currentTime + 0.05 // the tab slept: do not rush to catch up
  while (due < ctx.currentTime + LOOKAHEAD) {
    for (const n of track.steps[step]) play(n, due)
    step = nextStep(track, step)
    due += stepSeconds(track)
  }
}

function start() {
  if (!ctx) {
    ctx = new AudioContext()
    master = ctx.createGain()
    master.gain.value = gainOf(want.volume)
    master.connect(ctx.destination)
    echo = ctx.createDelay(2)
    const again = ctx.createGain()
    again.gain.value = ECHO.feedback
    const level = ctx.createGain()
    level.gain.value = ECHO.level
    echo.connect(again).connect(echo)
    echo.connect(level).connect(master)
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  echo!.delayTime.value = ECHO.steps * stepSeconds(track)
  void ctx.resume()
  if (timer === null) {
    due = ctx.currentTime + 0.05
    timer = setInterval(topUp, TICK)
    topUp()
  }
}

function stop() {
  if (timer !== null) clearInterval(timer)
  timer = null
  if (ctx) void ctx.suspend()
}

function onGesture() {
  waiting = false
  window.removeEventListener('pointerdown', onGesture)
  window.removeEventListener('keydown', onGesture)
  if (want.on) start()
}

/** call with the saved settings at load and after every change. `fromClick`: the change came from the student's own click */
export function applyMusic(s: MusicSettings, fromClick = false) {
  want = s
  if (s.track !== track.id) {
    track = trackOf(s.track) // another tune starts from its first bar
    step = 0
    if (echo) echo.delayTime.value = ECHO.steps * stepSeconds(track)
  }
  if (master && ctx) master.gain.setTargetAtTime(gainOf(s.volume), ctx.currentTime, 0.03)
  if (!s.on) return stop()
  if (ctx || fromClick) return start()
  if (!waiting) {
    waiting = true
    window.addEventListener('pointerdown', onGesture)
    window.addEventListener('keydown', onGesture)
  }
}
