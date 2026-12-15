import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ACTS, ALL, PLAYABLE, unlocked, type MissionMeta as Mission } from '@/content/acts'
import { releaseNumbers, textBar } from '@/lib/release'
import { actions, RANKS, rankOf, useProgress } from '@/lib/store'
import { cn } from '@/lib/utils'

const LOGO = `███████╗███████╗██████╗  ██████╗ ███████╗██╗      █████╗  ██████╗
╚══███╔╝██╔════╝██╔══██╗██╔═══██╗██╔════╝██║     ██╔══██╗██╔════╝
  ███╔╝ █████╗  ██████╔╝██║   ██║█████╗  ██║     ███████║██║  ███╗
 ███╔╝  ██╔══╝  ██╔══██╗██║   ██║██╔══╝  ██║     ██╔══██║██║   ██║
███████╗███████╗██║  ██║╚██████╔╝██║     ███████╗██║  ██║╚██████╔╝
╚══════╝╚══════╝╚═╝  ╚═╝ ╚═════╝ ╚═╝     ╚══════╝╚═╝  ╚═╝ ╚═════╝`
  // the shadow strokes blur at body sizes: keep the solid blocks
  .replace(/[╔╗╚╝═║]/g, ' ')
  .trimEnd()

const ORDER = ALL.map((m) => m.id)

function HandleForm() {
  const [name, setName] = useState('')
  const clean = name.replace(/[^\x21-\x7e]/g, '').slice(0, 16)
  const ok = clean.length >= 2
  return (
    <form
      className="flex flex-wrap items-center gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (ok) actions.setHandle(clean)
      }}
    >
      <label htmlFor="handle" className="text-heading">
        handle:
      </label>
      <Input id="handle" value={clean} onChange={(e) => setName(e.target.value)} placeholder="like n0p or byte_bandit" className="w-56" spellCheck={false} autoComplete="off" />
      <Button type="submit" variant="outline" disabled={!ok}>
        join the crew
      </Button>
    </form>
  )
}

function Welcome() {
  return (
    <section aria-labelledby="recruit" className="space-y-4 border-[3px] border-double border-primary p-5 sm:p-6">
      <div className="text-muted-foreground">─── OFFBY1 IS RECRUITING ───</div>
      <h2 id="recruit" className="sr-only">
        OFFBY1 is recruiting
      </h2>
      <p className="max-w-5xl leading-relaxed">
        The crew is one reverser short. You come in as a lurker with a debugger and one small job: a check to patch. Clear it and the jobs get
        bigger. Serials, keygens, packers, then the protections that ship today. Nobody asks what you know. They look at what you release.
      </p>
      <Button size="lg" asChild className="font-bold">
        <Link to="/m/b01">&gt; CRACK SOMETHING NOW_</Link>
      </Button>
      <p className="text-sm text-muted-foreground">No sign-up. Want your name on your releases? Pick a handle, now or later:</p>
      <HandleForm />
    </section>
  )
}

function Rank({ xp }: { xp: number }) {
  const rank = rankOf(xp)
  return (
    <section aria-labelledby="rank" className="space-y-2">
      <h2 id="rank" className="text-muted-foreground">
        ─── RANK ───
      </h2>
      <ol className="flex flex-wrap gap-x-5 gap-y-1">
        {RANKS.map((r, i) => (
          <li key={r.name} aria-current={i === rank.index ? 'step' : undefined} className={i === rank.index ? 'text-primary uppercase' : i < rank.index ? 'text-foreground' : 'text-muted-foreground'}>
            {i === rank.index && '▶ '}
            {r.name}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span aria-hidden="true" className="tracking-tighter text-primary">
          {textBar(rank.pct, 26)}
        </span>
        <span className="text-muted-foreground">{rank.next ? `${xp} / ${rank.next.xp} XP to ${rank.next.name}` : `${xp} XP. Top of the board.`}</span>
      </div>
      <p className="text-muted-foreground italic">“{rank.blurb}”</p>
    </section>
  )
}

type State = 'done' | 'next' | 'open' | 'locked' | 'soon'
const MARK: Record<State, [string, string, string]> = {
  done: ['[✓]', 'text-good', 'released'],
  next: ['[>]', 'text-primary', 'next up'],
  open: ['[ ]', 'text-muted-foreground', 'open'],
  locked: ['[·]', 'text-muted-foreground', 'locked'],
  soon: ['[~]', 'text-muted-foreground', 'in the pipe'],
}

function Row({ m, state, release, at }: { m: Mission; state: State; release?: number; at?: string }) {
  const [mark, color, label] = MARK[state]
  const dim = state === 'locked' || state === 'soon'
  const inner = (
    <div className={cn('grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-4 gap-y-1 px-3 py-2.5 sm:grid-cols-[4.5rem_minmax(0,1fr)_auto]', !dim && 'hover:bg-accent', state === 'next' && 'bg-primary/10 shadow-[inset_3px_0_0_var(--primary)]')}>
      <span className={color}>
        <span aria-hidden="true">{mark}</span> <span className="sr-only">{label}:</span>
        {m.id}
      </span>
      <div className="min-w-0">
        <span className={dim ? 'text-muted-foreground' : 'text-heading'}>{m.title}</span>
        {m.target && <span className="ml-2 text-xs text-muted-foreground">{m.target}</span>}
        {!dim && <p className="text-sm text-muted-foreground">{m.brief}</p>}
      </div>
      <div className="col-start-2 text-sm text-muted-foreground sm:col-start-3 sm:text-right">
        {state === 'soon' ? 'in the pipe' : release ? `OFFBY1 #${String(release).padStart(3, '0')} · ${at}` : `${m.minutes} min · ${m.xp} XP`}
      </div>
    </div>
  )
  return state === 'locked' || state === 'soon' ? inner : <Link to={`/m/${m.id}`}>{inner}</Link>
}

export default function Home() {
  const p = useProgress()
  const isOpen = (m: Mission) => unlocked(m.id, p.done)
  const next = PLAYABLE.find((m) => !p.done[m.id] && isOpen(m))
  const nextAct = next && ACTS.find((a) => a.missions.some((m) => m.id === next.id))
  const releases = releaseNumbers(ORDER, p.done)
  const state = (m: Mission): State =>
    m.status === 'soon' ? 'soon' : p.done[m.id] ? 'done' : !isOpen(m) ? 'locked' : m.id === next?.id ? 'next' : 'open'

  return (
    <div className="space-y-10">
      <header className="space-y-4">
        <h1 className="sr-only">ZeroFlag: reverse engineering from zero to hero</h1>
        <pre aria-hidden="true" className="overflow-hidden text-[2.1vw] leading-none text-primary sm:text-[15px]">
          {LOGO}
        </pre>
        <p className="flex flex-wrap gap-x-8 gap-y-1 text-muted-foreground">
          <span>reverse engineering from zero to hero</span>
          <span>you learn it by cracking things</span>
        </p>
      </header>

      {!p.handle && !Object.keys(p.done).length && !Object.keys(p.step).length ? (
        <Welcome />
      ) : (
        <section aria-labelledby="next" className="flex flex-wrap items-center justify-between gap-5 border-[3px] border-double border-primary p-5 sm:p-6">
          {next ? (
            <>
              <div className="min-w-0 flex-[1_1_32rem] space-y-1.5">
                <h2 id="next" className="text-muted-foreground">
                  ─── NEXT JOB ─── act {nextAct?.no} · {nextAct?.title.toLowerCase()}
                </h2>
                <p className="font-display text-4xl leading-none text-heading">
                  {next.id} · {next.title}
                </p>
                <p>{next.brief}</p>
                <p className="text-muted-foreground">
                  {next.binary && `target: ${next.binary} · `}
                  {next.minutes} min · +{next.xp} XP
                </p>
              </div>
              <Button size="lg" asChild className="font-bold">
                <Link to={`/m/${next.id}`}>{p.step[next.id] ? '> CONTINUE_' : '> TAKE THE JOB_'}</Link>
              </Button>
            </>
          ) : (
            <h2 id="next">All released, {p.handle || 'recruit'}. More targets are in the pipe.</h2>
          )}
          {!p.handle && (
            <div className="basis-full">
              <HandleForm />
            </div>
          )}
        </section>
      )}

      {(p.handle || p.xp > 0) && <Rank xp={p.xp} />}

      {ACTS.map((a) => {
        const playable = a.missions.filter((m) => m.status === 'playable')
        const done = playable.filter((m) => p.done[m.id]).length
        const active = a.missions.some((m) => ['done', 'next', 'open'].includes(state(m)))
        const head = (
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 className={active ? 'text-heading' : 'text-muted-foreground'}>
              <span aria-hidden="true" className="text-faint">
                ░▒▓{' '}
              </span>
              ACT {a.no} ── {a.title.toUpperCase()}
              <span aria-hidden="true" className="text-faint">
                {' '}▓▒░
              </span>
            </h2>
            <span className={cn('text-sm', playable.length && done === playable.length ? 'text-good' : 'text-muted-foreground')}>
              {done}/{playable.length} RELEASED · {a.missions.length} jobs
            </span>
          </div>
        )
        const body = (
          <>
            <p className="max-w-5xl text-sm leading-relaxed text-muted-foreground">
              {a.era}. {a.blurb}
            </p>
            <div className="grid grid-cols-1 divide-y divide-dashed border-y border-dashed">
              {a.missions.map((m) => (
                <Row key={m.id} m={m} state={state(m)} release={releases[m.id]} at={p.done[m.id]?.at} />
              ))}
            </div>
          </>
        )
        return active ? (
          <section key={a.id} className="space-y-3">
            {head}
            {body}
          </section>
        ) : (
          <details key={a.id} className="group space-y-3">
            <summary className="cursor-pointer list-none marker:hidden">
              {head}
              <span className="text-sm text-muted-foreground group-open:hidden">locked · show the jobs</span>
            </summary>
            <div className="mt-3 space-y-3">{body}</div>
          </details>
        )
      })}
    </div>
  )
}
