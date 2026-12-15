import { use, useCallback, useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { ArrowRight, Trophy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Chat, ChecklistStep, Debug64Step, DebugStep, HexEditStep, HexStep, QuizStep, ReadStep, SerialStep, TableStep, UploadStep } from '@/components/steps'
import { PLAYABLE, nextMission, unlocked } from '@/content/acts'
import { loadMission } from '@/content/load'
import { shownPos, shownSteps, stepMark } from '@/lib/stepnav'
import { binHref } from '@/lib/bin'
import { isPe, ZIP_PASSWORD } from '@/lib/pack'
import { ActShare } from '@/components/ActShare'
import { actClosedBy } from '@/lib/share'
import { track } from '@/lib/stats'
import { actions, localDay, useProgress } from '@/lib/store'
import { cn } from '@/lib/utils'
import NotFound from '@/pages/NotFound'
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
    line(`date    : ${localDay(new Date())}`),
    line(`skills  : ${m.skills.reduce((t, k) => (!t ? k : (t + ', ' + k).length <= 36 ? t + ', ' + k : t), '')}`),
    bar,
    line('greets to everyone who reads before patching.'),
    bar,
  ].join('\n')
  return <pre className="overflow-x-auto rounded-xl border bg-card p-4 font-mono text-xs leading-tight text-primary">{text}</pre>
}

export default function Mission() {
  const { id = '' } = useParams()
  const m = use(loadMission(id))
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

  // the funnel: which step of which mission people reach, and which missions they finish
  useEffect(() => {
    if (m && !wasDone) track('step', { mission: m.id, step: idx })
  }, [m, idx, wasDone])

  const onDone = useCallback(() => setReached((r) => Math.max(r, idx + 1)), [idx])
  const onHint = useCallback(() => setHints((h) => h + 1), [])

  const next = useCallback(() => {
    if (!m || !stepDone) return
    if (pos + 1 < shown.length) {
      const to = shown[pos + 1]
      setReached((r) => Math.max(r, to))
      setI(to)
    } else {
      if (!wasDone) track('done', { mission: m.id, hints })
      actions.complete(m.id, m.xp, hints)
      actions.setStep(m.id, 0)
      setFinished(true)
    }
  }, [m, stepDone, pos, shown, hints, wasDone])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (e.key === 'Enter' && !finished && !['INPUT', 'BUTTON', 'TEXTAREA'].includes(t.tagName)) next()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [next, finished])

  if (!m) return <NotFound />
  if (!shown.length) return <Navigate to="/" replace />
  // a shared link to a later mission shows what it is, and the way there
  if (!unlocked(m.id, p.done)) {
    const go = PLAYABLE.find((x) => !p.done[x.id] && unlocked(x.id, p.done))
    return (
      <div className="mx-auto max-w-2xl space-y-4 py-6">
        <p className="text-muted-foreground">─── LOCKED JOB ───</p>
        <h1 className="font-display text-4xl leading-none text-heading">
          {m.id} · {m.title}
        </h1>
        <p>{m.brief}</p>
        <p className="text-sm text-muted-foreground">
          {m.target && `${m.target} · `}about {m.minutes} min · {m.skills.join(', ')}
        </p>
        <p className="text-sm">Missions open in order: finish the ones before it first.</p>
        {go && (
          <Button asChild>
            <Link to={`/m/${go.id}`}>
              {p.done[PLAYABLE[0].id] ? 'Continue' : 'Start'} with {go.id}: {go.title} <ArrowRight />
            </Link>
          </Button>
        )}
      </div>
    )
  }

  if (finished) {
    const nx = nextMission(m.id)
    const cleared = actClosedBy(m.id)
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
        {cleared && <ActShare act={cleared} handle={p.handle || 'recruit'} />}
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
  const wide = step.kind === 'debug' || step.kind === 'debug64'
  const files = [m.binary, ...(m.extras ?? [])].filter((f): f is string => !!f)
  return (
    <div className="grid min-h-[calc(100dvh-7.5rem-1px)] grid-cols-1 grid-rows-[auto_1fr_auto] gap-x-10 gap-y-6 lg:grid-cols-[17rem_minmax(0,1fr)] lg:grid-rows-[1fr_auto]">
      <aside className="space-y-5 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-8rem)] lg:self-start lg:overflow-y-auto">
        <div className="space-y-1">
          <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">
            &lt; missions
          </Link>
          <h1 className="font-display text-4xl leading-none text-heading">
            {m.id} · {m.title}
          </h1>
          <p className="text-sm text-muted-foreground">
            {m.target && `${m.target} · `}about {m.minutes} min · {m.xp} XP
          </p>
        </div>
        {files.length > 0 && (
          <ul className="space-y-1 text-sm">
            {files.map((f) => (
              <li key={f}>
                <a href={binHref(f)} download className="break-all text-primary hover:underline">
                  ↓ {f}
                </a>
              </li>
            ))}
            {files.some(isPe) && <li className="text-muted-foreground">zip password: {ZIP_PASSWORD}</li>}
          </ul>
        )}
        <nav aria-label="Steps" className="max-lg:hidden">
          <div className="mb-1 text-sm text-muted-foreground">─── STEPS ───</div>
          <ol className="space-y-0.5 text-sm">
            {shown.map((j) => {
              const open = j <= reached || wasDone
              const state = stepMark(j, idx, reached, wasDone)
              return (
                <li key={j}>
                  <button
                    disabled={!open}
                    aria-current={state === 'now' ? 'step' : undefined}
                    onClick={() => setI(j)}
                    className={cn(
                      'grid w-full grid-cols-[2.2rem_minmax(0,1fr)] px-2 py-1 text-left',
                      state === 'now' ? 'bg-primary/10 text-primary shadow-[inset_3px_0_0_var(--primary)]' : state === 'done' ? 'text-muted-foreground hover:text-foreground' : 'text-muted-foreground',
                    )}
                  >
                    <span aria-hidden="true">{state === 'now' ? '>' : state === 'done' ? '✓' : '·'}</span>
                    <span>{all[j].title}</span>
                  </button>
                </li>
              )
            })}
          </ol>
        </nav>
      </aside>

      <div key={idx} className={cn('pop-in min-w-0 space-y-5', !wide && 'max-w-4xl')}>
        <h2 className="text-lg text-heading">
          <span className="text-muted-foreground">
            {String(pos + 1).padStart(2, '0')}/{String(shown.length).padStart(2, '0')} ──{' '}
          </span>
          {step.title}
        </h2>
        {step.kind === 'chat' && <Chat lines={step.lines} />}
        {step.kind === 'read' && <ReadStep step={step} />}
        {step.kind === 'quiz' && <QuizStep step={step} {...common} />}
        {step.kind === 'hex' && <HexStep step={step} {...common} />}
        {step.kind === 'debug' && <DebugStep step={step} {...common} />}
        {step.kind === 'debug64' && <Debug64Step step={step} {...common} />}
        {step.kind === 'table' && <TableStep step={step} {...common} />}
        {step.kind === 'checklist' && <ChecklistStep step={step} {...common} />}
        {step.kind === 'hexedit' && <HexEditStep step={step} {...common} />}
        {step.kind === 'upload' && (
          <UploadStep step={step} rehearsed={all.some((s, j) => j < idx && ((s.kind === 'debug64' && !s.practice) || s.kind === 'hexedit') && reached > j)} {...common} />
        )}
        {step.kind === 'serial' && <SerialStep step={step} {...common} />}
      </div>

      <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-x-2 gap-y-1 bg-primary px-2 py-1.5 sm:gap-x-4 sm:px-3 text-sm text-primary-foreground lg:col-span-2">
        <span className="font-bold">■ {m.id}</span>
        <span>
          <span className="max-sm:sr-only">step </span>
          {pos + 1}/{shown.length}
        </span>
        {hints > 0 && <span className="max-sm:hidden">{hints} hint{hints > 1 ? 's' : ''} used</span>}
        <span className="max-sm:hidden">+{m.xp} XP</span>
        <span className="ml-auto hidden opacity-80 sm:inline">{stepDone ? 'Enter: go on' : 'finish this step to go on'}</span>
        <button disabled={pos === 0} onClick={() => setI(shown[pos - 1])} className="px-2 py-0.5 hover:bg-primary-foreground/15 disabled:opacity-40 max-sm:ml-auto">
          &lt; back
        </button>
        <button disabled={!stepDone} onClick={next} className="border border-primary-foreground/60 px-2 py-0.5 font-bold hover:bg-primary-foreground/15 disabled:opacity-40">
          {pos + 1 < shown.length ? 'continue >' : 'RELEASE IT >'}
        </button>
      </div>
    </div>
  )
}
