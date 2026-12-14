import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Clock, Download, Trophy } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Chat, ChecklistStep, Debug64Step, DebugStep, HexStep, QuizStep, ReadStep, SerialStep, TableStep, UploadStep } from '@/components/steps'
import { nextMission } from '@/content/acts'
import { findMission } from '@/content/curriculum'
import { shownPos, shownSteps } from '@/lib/stepnav'
import { actions, useProgress } from '@/lib/store'
import { cn } from '@/lib/utils'
import type { Mission as M, Step } from '@/content/types'

/** steps the student can simply read past */
const passive = (s: Step) => s.kind === 'chat' || s.kind === 'read'

function Nfo({ m, handle }: { m: M; handle: string }) {
  const bar = '+' + '-'.repeat(48) + '+'
  const line = (l: string) => `| ${l.padEnd(46)} |`
  const text = [
    bar,
    line('  O F F B Y 1   p r e s e n t s'),
    bar,
    line(`release : ${(m.target ?? m.title).slice(0, 36)}`),
    line(`cracker : ${handle}`),
    line(`date    : ${new Date().toISOString().slice(0, 10)}`),
    line(`skills  : ${m.skills.reduce((t, k) => (!t ? k : (t + ', ' + k).length <= 36 ? t + ', ' + k : t), '')}`),
    bar,
    line('greets to everyone who reads before patching.'),
    bar,
  ].join('\n')
  return <pre className="overflow-x-auto rounded-xl border bg-card p-4 font-mono text-xs leading-tight text-primary">{text}</pre>
}

export default function Mission() {
  const { id = '' } = useParams()
  const m = findMission(id)
  const p = useProgress()
  const focus = p.settings.focus
  const all = useMemo(() => m?.steps ?? [], [m])
  const shown = useMemo(() => shownSteps(all, focus), [all, focus])
  const [i, setI] = useState(() => Math.min(p.step[id] ?? 0, Math.max(all.length - 1, 0)))
  const [reached, setReached] = useState(i) // steps before this one are finished
  const [hints, setHints] = useState(0)
  const [finished, setFinished] = useState(false)
  const [wasDone] = useState(() => !!p.done[id]) // done before this visit

  const pos = shownPos(shown, i)
  const idx = shown[pos] ?? 0
  const step = all[idx]
  const stepDone = step ? passive(step) || reached > idx || wasDone : false

  useEffect(() => {
    if (m && !finished) actions.setStep(m.id, idx)
    window.scrollTo({ top: 0 })
  }, [m, idx, finished])

  const onDone = useCallback(() => setReached((r) => Math.max(r, idx + 1)), [idx])
  const onHint = useCallback(() => setHints((h) => h + 1), [])

  const next = useCallback(() => {
    if (!m || !stepDone) return
    if (pos + 1 < shown.length) {
      const to = shown[pos + 1]
      setReached((r) => Math.max(r, to))
      setI(to)
    } else {
      actions.complete(m.id, m.xp, hints)
      actions.setStep(m.id, 0)
      setFinished(true)
    }
  }, [m, stepDone, pos, shown, hints])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (e.key === 'Enter' && !finished && !['INPUT', 'BUTTON', 'TEXTAREA'].includes(t.tagName)) next()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [next, finished])

  if (!m || m.status !== 'playable' || !shown.length) return <Navigate to="/" replace />

  if (finished) {
    const nx = nextMission(m.id)
    return (
      <div className="pop-in mx-auto max-w-xl space-y-5 py-6 text-center">
        <Trophy className="mx-auto size-10 text-primary" />
        <h1 className="text-2xl font-semibold tracking-tight">Released: {m.title}</h1>
        <p className="text-muted-foreground">
          {wasDone ? 'Done again. Reps are how it sticks.' : `+${m.xp} XP`}
          {hints > 0 && ` · ${hints} hint${hints > 1 ? 's' : ''} used. that is what they are for`}
        </p>
        <div className="text-left">
          <Nfo m={m} handle={p.handle || 'recruit'} />
        </div>
        <div className="flex justify-center gap-2">
          <Button variant="outline" asChild>
            <Link to="/">All missions</Link>
          </Button>
          {nx && (
            <Button asChild>
              <Link to={`/m/${nx.id}`}>
                Next: {nx.title} <ArrowRight />
              </Link>
            </Button>
          )}
        </div>
      </div>
    )
  }

  const common = { onDone, onHint, done: reached > idx || wasDone }
  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
        <Link to="/" className="flex items-center gap-1 hover:text-foreground">
          <ArrowLeft className="size-4" /> Missions
        </Link>
        <span className="font-medium text-foreground">{m.title}</span>
        <span className="flex items-center gap-1">
          <Clock className="size-3.5" /> about {m.minutes} min
        </span>
        {m.binary && (
          <a href={`${import.meta.env.BASE_URL}bin/${m.binary}`} download className="flex items-center gap-1 text-primary hover:underline">
            <Download className="size-3.5" /> {m.binary}
          </a>
        )}
        {m.extras?.map((f) => (
          <a key={f} href={`${import.meta.env.BASE_URL}bin/${f}`} download className="flex items-center gap-1 text-primary hover:underline">
            <Download className="size-3.5" /> {f}
          </a>
        ))}
      </div>

      <div className="mb-6 flex gap-1" aria-label={`Step ${pos + 1} of ${shown.length}`}>
        {shown.map((j, k) => (
          <button
            key={j}
            aria-label={`Go to step ${k + 1}`}
            disabled={j > reached && !wasDone}
            onClick={() => setI(j)}
            className={cn('h-2 flex-1 rounded-full transition-colors', k < pos ? 'bg-primary' : k === pos ? 'bg-primary/60' : 'bg-muted', (j <= reached || wasDone) && 'cursor-pointer')}
          />
        ))}
      </div>

      <div key={idx} className="pop-in space-y-5">
        <div className="flex items-center gap-2">
          <Badge variant="secondary">
            {pos + 1} / {shown.length}
          </Badge>
          <h1 className="text-xl font-semibold tracking-tight">{step.title}</h1>
        </div>
        {step.kind === 'chat' && <Chat lines={step.lines} />}
        {step.kind === 'read' && <ReadStep step={step} />}
        {step.kind === 'quiz' && <QuizStep step={step} {...common} />}
        {step.kind === 'hex' && <HexStep step={step} {...common} />}
        {step.kind === 'debug' && <DebugStep step={step} {...common} />}
        {step.kind === 'debug64' && <Debug64Step step={step} {...common} />}
        {step.kind === 'table' && <TableStep step={step} {...common} />}
        {step.kind === 'checklist' && <ChecklistStep step={step} {...common} />}
        {step.kind === 'upload' && <UploadStep step={step} {...common} />}
        {step.kind === 'serial' && <SerialStep step={step} {...common} />}
      </div>

      <div className="mt-8 flex items-center justify-between border-t pt-4">
        <Button variant="ghost" disabled={pos === 0} onClick={() => setI(shown[pos - 1])}>
          <ArrowLeft /> Back
        </Button>
        <span className="hidden text-xs text-muted-foreground sm:block">{stepDone ? 'Press Enter to go on' : 'Finish this step to go on'}</span>
        <Button disabled={!stepDone} onClick={next}>
          {pos + 1 < shown.length ? 'Continue' : 'Release it'} <ArrowRight />
        </Button>
      </div>
    </div>
  )
}
