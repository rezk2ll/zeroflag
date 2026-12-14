import type { Settings } from '@/lib/store'

type Classes = { toggle(name: string, on: boolean): unknown }

export function applyLook(s: Settings, classes: Classes = document.documentElement.classList) {
  classes.toggle('calm', s.calm)
  classes.toggle('big', s.bigText)
  classes.toggle('light', s.light)
  classes.toggle('dark', !s.light)
}
