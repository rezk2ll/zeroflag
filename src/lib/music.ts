// Plays song.ts with the Web Audio API: soft triangle waves, a sine bass and an echo on the melody.
// Browsers only let sound start after a click or a key press, so a saved "on" waits for the first one.
import { SONG, hertz, nextStep, stepSeconds, type Note } from '@/lib/song'

export interface MusicSettings {
  on: boolean
  /** 0 to 100 */
  volume: number
}

const LOOKAHEAD = 0.25 // seconds of notes kept scheduled ahead of the clock
const TICK = 60 // ms between top-ups
/** loudness of each voice before the master volume */
const MIX = { lead: 0.2, arp: 0.085, bass: 0.22 }
const ECHO = { steps: 3, feedback: 0.38, level: 0.32 } // the melody comes back three steps later, quieter each time

let ctx: AudioContext | null = null
let master: GainNode | null = null
let echo: DelayNode | null = null
let timer: ReturnType<typeof setInterval> | null = null
let step = 0
let due = 0
let want: MusicSettings = { on: false, volume: 50 }
let waiting = false

/** slider position to gain: squared, because ears hear loudness in ratios */
export const gainOf = (volume: number) => (Math.min(100, Math.max(0, volume)) / 100) ** 2 * 0.6

/** one soft note: fades in, holds, fades out past its end so that notes melt into each other */
function tone(type: OscillatorType, freq: number, at: number, length: number, peak: number, attack: number, tail: number, echoed: boolean) {
  const osc = ctx!.createOscillator()
  const env = ctx!.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, at)
  env.gain.setValueAtTime(0, at)
  env.gain.linearRampToValueAtTime(peak, at + attack)
  env.gain.setValueAtTime(peak, at + Math.max(attack, length * 0.5))
  env.gain.linearRampToValueAtTime(0, at + length + tail)
  osc.connect(env).connect(master!)
  if (echoed) env.connect(echo!)
  osc.start(at)
  osc.stop(at + length + tail + 0.02)
}

function play(n: Note, at: number) {
  const length = n.len * stepSeconds
  if (n.ch === 'lead') tone('triangle', hertz(n.midi), at, length, MIX.lead, 0.04, 0.3, true)
  else if (n.ch === 'arp') tone('triangle', hertz(n.midi), at, length, MIX.arp, 0.015, 0.25, false)
  else tone('sine', hertz(n.midi), at, length, MIX.bass, 0.08, 0.2, false)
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
    echo = ctx.createDelay(2)
    echo.delayTime.value = ECHO.steps * stepSeconds
    const again = ctx.createGain()
    again.gain.value = ECHO.feedback
    const level = ctx.createGain()
    level.gain.value = ECHO.level
    echo.connect(again).connect(echo)
    echo.connect(level).connect(master)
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
