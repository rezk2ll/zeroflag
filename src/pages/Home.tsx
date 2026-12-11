import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Check, Clock, Hourglass, Lock, Play } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { ACTS, PLAYABLE, unlocked } from '@/content/curriculum'
import { actions, rankOf, useProgress } from '@/lib/store'
import { cn } from '@/lib/utils'
import type { Mission } from '@/content/types'

function Welcome() {
  const [name, setName] = useState('')
  const clean = name.replace(/[^\x21-\x7e]/g, '').slice(0, 16)
  const ok = clean.length >= 2
  return (
    <Card className="border-primary/40">
      <CardHeader>
        <CardTitle className="text-xl">OFFBY1 is recruiting.</CardTitle>
        <CardDescription className="text-[15px] leading-relaxed">
          The crew needs one more person who can open a program and make it say yes. You come in as a lurker with a debugger and one small job: a
          check to patch. After that come serials, keygens, packers, and the protections that ship today. Nobody here started out knowing any
          of it. You learn it on the job.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (ok) actions.setHandle(clean)
          }}
        >
          <label htmlFor="handle" className="text-sm font-medium">
            Pick your handle:
          </label>
          <Input id="handle" value={clean} onChange={(e) => setName(e.target.value)} placeholder="like n0p or byte_bandit" className="w-56 font-mono" spellCheck={false} autoComplete="off" />
          <Button type="submit" disabled={!ok}>
            Join the crew <ArrowRight />
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}

function Row({ m, open, done }: { m: Mission; open: boolean; done: boolean }) {
  const soon = m.status === 'soon'
  const inner = (
    <div className={cn('flex items-center gap-3 rounded-lg border px-3 py-2.5', open && 'hover:bg-accent', (!open || soon) && 'opacity-60', done && 'border-primary/30')}>
      <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-full', done ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}>
        {done ? <Check className="size-4" /> : soon ? <Hourglass className="size-3.5" /> : open ? <Play className="size-3.5" /> : <Lock className="size-3.5" />}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-medium">{m.title}</span>
          {m.target && <span className="text-xs text-muted-foreground">{m.target}</span>}
        </div>
        <p className="truncate text-sm text-muted-foreground">{m.brief}</p>
      </div>
      <div className="hidden shrink-0 items-center gap-2 text-xs text-muted-foreground sm:flex">
        {soon ? (
          <Badge variant="outline">in production</Badge>
        ) : (
          <>
            <span className="flex items-center gap-1">
              <Clock className="size-3" />
              {m.minutes} min
            </span>
            <Badge variant="secondary">{m.xp} XP</Badge>
          </>
        )}
      </div>
    </div>
  )
  return open && !soon ? <Link to={`/m/${m.id}`}>{inner}</Link> : inner
}

export default function Home() {
  const p = useProgress()
  const rank = rankOf(p.xp)
  const isOpen = (m: Mission) => m.status === 'playable' && (unlocked(m.id, p.done) || ACTS.some((a) => a.missions.find((x) => x.status === 'playable')?.id === m.id))
  const next = PLAYABLE.find((m) => !p.done[m.id] && isOpen(m))
  const doneCount = PLAYABLE.filter((m) => p.done[m.id]).length

  return (
    <div className="space-y-8">
      {!p.handle ? (
        <Welcome />
      ) : (
        <Card className="border-primary/40">
          <CardHeader>
            <CardDescription>
              {rank.name} · {rank.blurb}
            </CardDescription>
            <CardTitle className="text-xl">{next ? (doneCount ? `Welcome back, ${p.handle}.` : `You’re in, ${p.handle}.`) : `All released, ${p.handle}.`}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-4">
            {next ? (
              <>
                <Button size="lg" asChild>
                  <Link to={`/m/${next.id}`}>
                    {p.step[next.id] ? 'Continue' : 'Start'}: {next.title} <ArrowRight />
                  </Link>
                </Button>
                <span className="text-sm text-muted-foreground">
                  about {next.minutes} min · {next.xp} XP
                </span>
              </>
            ) : (
              <span className="text-sm text-muted-foreground">You finished every mission that exists so far. More are in production.</span>
            )}
          </CardContent>
        </Card>
      )}

      {ACTS.map((a) => {
        const playable = a.missions.filter((m) => m.status === 'playable')
        const done = playable.filter((m) => p.done[m.id]).length
        return (
          <section key={a.id} className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm text-primary">ACT {a.no}</span>
                  <Badge variant="outline">{a.era}</Badge>
                </div>
                <h2 className="text-lg font-semibold tracking-tight">{a.title}</h2>
              </div>
              {playable.length > 0 && (
                <div className="w-40 text-right text-xs text-muted-foreground">
                  {done} / {playable.length} released
                  <Progress value={(done / playable.length) * 100} className="mt-1 h-1.5" />
                </div>
              )}
            </div>
            <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">{a.blurb}</p>
            <div className="grid gap-2">
              {a.missions.map((m) => (
                <Row key={m.id} m={m} open={!!p.handle && isOpen(m)} done={!!p.done[m.id]} />
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}
