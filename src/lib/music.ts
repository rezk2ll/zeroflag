// Plays song.ts with the Web Audio API: two square waves, a triangle and noise, like an old tracker.
// Browsers only let sound start after a click or a key press, so a saved "on" waits for the first one.
import { SONG, hertz, nextStep, stepSeconds, type Note } from '@/lib/song'

export interface MusicSettings {
  on: boolean
  /** 0 to 100 */
  volume: number
}

const LOOKAHEAD = 0.25 // seconds of notes kept scheduled ahead of the clock
const TICK = 60 // ms between top-ups
/** loudness of each channel before the master volume */
const MIX = { lead: 0.16, arp: 0.055, bass: 0.3, kick: 0.5, snare: 0.22, hat: 0.07 }

let ctx: AudioContext | null = null
let master: GainNode | null = null
let noise: AudioBuffer | null = null
let timer: ReturnType<typeof setInterval> | null = null
let step = 0
let due = 0
let want: MusicSettings = { on: false, volume: 50 }
let waiting = false

/** slider position to gain: squared, because ears hear loudness in ratios */
export const gainOf = (volume: number) => (Math.min(100, Math.max(0, volume)) / 100) ** 2 * 0.6

function tone(type: OscillatorType, freq: number, at: number, length: number, peak: number, glideTo?: number) {
  const osc = ctx!.createOscillator()
  const env = ctx!.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, at)
  if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, at + length)
  env.gain.setValueAtTime(0, at)
  env.gain.linearRampToValueAtTime(peak, at + 0.005)
  env.gain.setValueAtTime(peak, at + length * 0.6)
  env.gain.linearRampToValueAtTime(0, at + length)
  osc.connect(env).connect(master!)
  osc.start(at)
  osc.stop(at + length + 0.02)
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
  const length = n.len * stepSeconds
  if (n.ch === 'lead') tone('square', hertz(n.midi), at, length * 0.95, MIX.lead)
  else if (n.ch === 'arp') tone('square', hertz(n.midi), at, length * 0.8, MIX.arp)
  else if (n.ch === 'bass') tone('triangle', hertz(n.midi), at, length * 0.9, MIX.bass)
  else if (n.ch === 'kick') tone('sine', 150, at, 0.12, MIX.kick, 40)
  else if (n.ch === 'snare') hiss(at, 0.11, MIX.snare, 1200)
  else hiss(at, 0.03, MIX.hat, 7000)
}

function topUp() {
  if (!ctx) return
  if (due < ctx.currentTime) due = ctx.currentTime + 0.05 // the tab slept: do not rush to catch up
  while (due < ctx.currentTime + LOOKAHEAD) {
    for (const n of SONG[step]) play(n, due)
    step = nextStep(step)
    due += stepSeconds
  }
}

function start() {
  if (!ctx) {
    ctx = new AudioContext()
    master = ctx.createGain()
    master.gain.value = gainOf(want.volume)
    master.connect(ctx.destination)
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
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
  if (master && ctx) master.gain.setTargetAtTime(gainOf(s.volume), ctx.currentTime, 0.03)
  if (!s.on) return stop()
  if (ctx || fromClick) return start()
  if (!waiting) {
    waiting = true
    window.addEventListener('pointerdown', onGesture)
    window.addEventListener('keydown', onGesture)
  }
}
