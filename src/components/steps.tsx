// One component per kind of mission step. Each calls onDone() once the student has done its one thing.
import { Suspense, lazy, useCallback, useRef, useState } from 'react'
import { Check, Lightbulb, Upload, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Debugger } from '@/components/Debugger'
import { Rich, inline } from '@/lib/rich'
import { serialMatches } from '@/lib/serial'
import { run, type SimProgram, type SimState } from '@/lib/sim'
import { useProgress } from '@/lib/store'
import { checkUpload } from '@/lib/upload'
import { decimalOfHex, missText } from '@/lib/drill'
import { cn } from '@/lib/utils'
import type { ChatLine, Run64, Speaker, Step } from '@/content/types'

// the real-program debugger brings a decoder of almost 2 MB: load it only when a mission needs it
const Debugger64 = lazy(() => import('@/components/Debugger64'))
const HexEditor = lazy(() => import('@/components/HexEditor'))

type StepOf<K extends Step['kind']> = Extract<Step, { kind: K }>
interface Common {
  onDone: () => void
  onHint: () => void
  done: boolean
}

const CREW: Record<Speaker, { name: string; role: string; color: string }> = {
  kestrel: { name: 'kestrel', role: 'crew lead', color: 'text-sky-400' },
  mov_eax: { name: 'mov_eax', role: 'old-school cracker', color: 'text-amber-400' },
  patchwork: { name: 'patchwork', role: 'tester', color: 'text-fuchsia-400' },
  you: { name: 'you', role: '', color: 'text-primary' },
}

export function Chat({ lines }: { lines: ChatLine[] }) {
  const handle = useProgress().handle || 'you'
  return (
    <div className="space-y-1.5 rounded-xl border bg-card p-4 font-mono text-sm">
      <div className="mb-2 text-xs text-muted-foreground">#offby1 — private channel</div>
      {lines.map((l, i) => (
        <div key={i} className="pop-in leading-relaxed" style={{ animationDelay: `${i * 90}ms` }}>
          <span className={cn('font-semibold', CREW[l.who].color)}>&lt;{l.who === 'you' ? handle : CREW[l.who].name}&gt;</span>{' '}
          <span className="font-sans">{inline(l.text.replaceAll('@handle', handle))}</span>
        </div>
      ))}
    </div>
  )
}

export function Hints({ hints, onHint }: { hints: string[]; onHint: () => void }) {
  const [shown, setShown] = useState(0)
  if (!hints.length) return null
  return (
    <div className="space-y-2">
      {hints.slice(0, shown).map((t, i) => (
        <div key={i} className="pop-in flex gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm">
          <Lightbulb className="mt-0.5 size-4 shrink-0 text-amber-500" />
          <span>{inline(t)}</span>
        </div>
      ))}
      {shown < hints.length && (
        <Button
          variant="ghost"
          size="sm"
          className="text-muted-foreground"
          onClick={() => {
            setShown(shown + 1)
            onHint()
          }}
        >
          <Lightbulb /> {shown ? 'Another hint' : 'Stuck? Take a hint'} ({shown}/{hints.length})
        </Button>
      )}
    </div>
  )
}

function Win({ text }: { text: string }) {
  return (
    <div className="pop-in flex gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm">
      <Check className="mt-0.5 size-4 shrink-0 text-emerald-500" />
      <span>{inline(text)}</span>
    </div>
  )
}

function Miss({ text }: { text: string }) {
  return (
    <div className="pop-in flex gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
      <X className="mt-0.5 size-4 shrink-0 text-destructive" />
      <span>{inline(text)}</span>
    </div>
  )
}

export function ReadStep({ step }: { step: StepOf<'read'> }) {
  return (
    <div className="space-y-4">
      {step.tldr && (
        <div className="rounded-lg border border-primary/30 bg-primary/10 px-4 py-3 text-sm">
          <span className="font-semibold text-primary">In one line: </span>
          {inline(step.tldr)}
        </div>
      )}
      <Rich text={step.body} className="text-[15px]" />
    </div>
  )
}

export function QuizStep({ step, onDone, done }: { step: StepOf<'quiz'> } & Common) {
  const [pick, setPick] = useState<number | null>(null)
  const right = pick === step.answer
  return (
    <div className="space-y-3">
      <p className="text-[15px] font-medium">{inline(step.question)}</p>
      <div className="grid gap-2">
        {step.options.map((o, i) => (
          <button
            key={i}
            disabled={done}
            onClick={() => {
              setPick(i)
              if (i === step.answer) onDone()
            }}
            className={cn(
              'rounded-lg border px-4 py-3 text-left text-sm transition-colors hover:bg-accent disabled:cursor-default',
              pick === i && (i === step.answer ? 'border-emerald-500 bg-emerald-500/10' : 'border-destructive bg-destructive/10'),
              done && i === step.answer && 'border-emerald-500 bg-emerald-500/10',
            )}
          >
            {inline(o)}
          </button>
        ))}
      </div>
      {pick !== null && !right && !done && <Miss text="Not that one. Read it once more and try again: guessing costs nothing here." />}
      {(right || done) && <Win text={step.explain} />}
    </div>
  )
}

export function HexStep({ step, onDone, onHint, done }: { step: StepOf<'hex'> } & Common) {
  const [round, setRound] = useState(done ? step.rounds.length : 0)
  const [val, setVal] = useState('')
  const [bad, setBad] = useState(false)
  const r = step.rounds[round]
  const norm = (s: string) => s.trim().toLowerCase().replace(/^0x/, '').replace(/h$/, '').replace(/^0+(?=.)/, '').replace(/\s+/g, ' ')
  const submit = () => {
    if (!r) return
    if (norm(val) === norm(r.answer)) {
      setVal('')
      setBad(false)
      if (round + 1 === step.rounds.length) onDone()
      setRound(round + 1)
    } else setBad(true)
  }
  return (
    <div className="space-y-4">
      <Rich text={step.intro} className="text-[15px]" />
      <div className="flex gap-1.5">
        {step.rounds.map((_, i) => (
          <span key={i} className={cn('h-1.5 flex-1 rounded-full', i < round ? 'bg-primary' : 'bg-muted')} />
        ))}
      </div>
      {r ? (
        <div key={round} className="pop-in space-y-3 rounded-xl border bg-card p-4">
          <p className="font-medium">{inline(r.ask)}</p>
          <div className="flex gap-2">
            <Input
              autoFocus
              value={val}
              onChange={(e) => {
                setVal(e.target.value)
                setBad(false)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.stopPropagation()
                  submit()
                }
              }}
              className="max-w-48 font-mono"
              spellCheck={false}
              aria-invalid={bad}
            />
            <Button onClick={submit}>Check</Button>
          </div>
          {bad && <Miss text={missText(r.ask, norm(val), norm(r.answer))} />}
          <Hints key={round} hints={[r.hint]} onHint={onHint} />
        </div>
      ) : (
        <Win text={step.win ?? 'All right. You read hex now.'} />
      )}
    </div>
  )
}

export function DebugStep({ step, onDone, onHint, done }: { step: StepOf<'debug'> } & Common) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [ranOk, setRanOk] = useState(false)
  const [answer, setAnswer] = useState('')
  const fired = useRef(false)

  const onChange = useCallback(
    (s: SimState, p: SimProgram) => {
      if (fired.current) return
      const over = s.status === 'done' || s.status === 'crashed'
      if (!over) return setMsg(null)
      if (step.canPatch) {
        // a patch has to work on a clean run: flags flipped by hand don't count
        const clean = run(p)
        if (step.goal(clean, p)) {
          if (step.ask) return setRanOk(true)
          fired.current = true
          setMsg(null)
          return onDone()
        }
        if (step.goal(s, p))
          return setMsg({
            ok: false,
            text: 'It worked this once, because you changed a flag by hand. That proves you found the right spot. Now make it permanent: change the code (select the line, press **Space**).',
          })
        return setMsg({
          ok: false,
          text: s.status === 'crashed' ? 'Crashed. Look at the red line, press **Undo patches** and try another way.' : 'It ran, but not where we want it. **Restart** and look again.',
        })
      }
      if (step.goal(s, p)) {
        if (step.ask) return setRanOk(true)
        fired.current = true
        return onDone()
      }
      setMsg({ ok: false, text: 'Not there yet. Press **Restart** and try again.' })
    },
    [step, onDone],
  )

  const checkAnswer = () => {
    const n = (x: string) => x.trim().toLowerCase().replace(/^0x/, '').replace(/h$/, '').replace(/^0+(?=.)/, '')
    if (step.ask && n(answer) === n(step.ask.answer)) {
      fired.current = true
      setMsg(null)
      onDone()
    } else if (step.ask && decimalOfHex(answer, step.ask.answer))
      setMsg({ ok: false, text: `Right number, wrong base: ${answer.trim()} is the decimal value. Registers show hex: type it the way the pane shows it.` })
    else setMsg({ ok: false, text: 'That is not what the register shows. Step again and read it off the right-hand pane.' })
  }

  return (
    <div className="space-y-4">
      <Rich text={step.intro} className="text-[15px]" />
      <div className="rounded-lg border border-primary/30 bg-primary/10 px-4 py-3 text-sm">
        <span className="font-semibold text-primary">Your task: </span>
        {inline(step.task)}
      </div>
      <Debugger program={step.program} canPatch={step.canPatch} pseudo={step.pseudo} onChange={onChange} />
      {step.ask && (ranOk || done) && !done && (
        <div className="pop-in flex flex-wrap items-center gap-2 rounded-xl border bg-card p-4">
          <span className="text-sm font-medium">{inline(step.ask.question)}</span>
          <Input
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.stopPropagation()
                checkAnswer()
              }
            }}
            className="w-32 font-mono"
            spellCheck={false}
          />
          <Button onClick={checkAnswer}>Check</Button>
        </div>
      )}
      {msg && !done && <Miss text={msg.text} />}
      {done ? <Win text={step.win} /> : <Hints hints={step.hints} onHint={onHint} />}
    </div>
  )
}

export function Debug64Step({ step, onDone, onHint, done }: { step: StepOf<'debug64'> } & Common) {
  const [msg, setMsg] = useState('')
  const onRun = useCallback(
    (live: Run64, clean: Run64) => {
      if (step.goal(clean)) {
        setMsg('')
        return onDone()
      }
      setMsg(
        step.goal(live)
          ? 'It worked this once, because you changed something by hand while it ran. That proves the spot. Now make it work on a fresh run.'
          : live.status === 'crashed'
            ? 'Crashed. Read the line under the code, then **Restart** (or **Undo patches**) and try another way.'
            : 'It ran to the end, but not where we want it. **Restart** and look again.',
      )
    },
    [step, onDone],
  )
  return (
    <div className="space-y-4">
      <Rich text={step.intro} className="text-[15px]" />
      <div className="rounded-lg border border-primary/30 bg-primary/10 px-4 py-3 text-sm">
        <span className="font-semibold text-primary">Your task: </span>
        {inline(step.task)}
      </div>
      <Suspense fallback={<div className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">Loading the debugger…</div>}>
        <Debugger64 binary={step.binary} start={step.start} view={step.view} cave={step.cave} dump={step.dump} files={step.files} canPatch={step.canPatch} canFiles={step.canFiles} fields={step.fields} clicks={step.clicks} onRun={onRun} />
      </Suspense>
      {msg && !done && <Miss text={msg} />}
      {done ? <Win text={step.win} /> : <Hints hints={step.hints} onHint={onHint} />}
    </div>
  )
}

export function HexEditStep({ step, onDone, onHint, done }: { step: StepOf<'hexedit'> } & Common) {
  const [msg, setMsg] = useState('')
  const check = (bytes: Uint8Array) => {
    const err = checkUpload(step, bytes)
    setMsg(err ?? '')
    if (!err) onDone()
  }
  return (
    <div className="space-y-4">
      <Rich text={step.intro} className="text-[15px]" />
      <div className="rounded-lg border border-primary/30 bg-primary/10 px-4 py-3 text-sm">
        <span className="font-semibold text-primary">Your task: </span>
        {inline(step.task)}
      </div>
      <Suspense fallback={<div className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">Loading the hex editor…</div>}>
        <HexEditor binary={step.binary} onCheck={check} />
      </Suspense>
      {msg && !done && <Miss text={msg} />}
      {done ? <Win text={step.win} /> : <Hints hints={step.hints} onHint={onHint} />}
    </div>
  )
}

export function ChecklistStep({ step, onDone, done }: { step: StepOf<'checklist'> } & Common) {
  const [ticked, setTicked] = useState<boolean[]>(() => step.items.map(() => done))
  return (
    <div className="space-y-4">
      <Rich text={step.intro} className="text-[15px]" />
      <div className="space-y-2">
        {step.items.map((it, i) => (
          <label key={i} className={cn('flex cursor-pointer items-start gap-3 rounded-lg border px-4 py-3 text-sm hover:bg-accent', ticked[i] && 'border-primary/40 bg-primary/5')}>
            <input
              type="checkbox"
              className="mt-0.5 size-4 accent-[var(--primary)]"
              checked={ticked[i]}
              onChange={(e) => {
                const n = ticked.map((t, j) => (j === i ? e.target.checked : t))
                setTicked(n)
                if (n.every(Boolean)) onDone()
              }}
            />
            <span>{inline(it)}</span>
          </label>
        ))}
      </div>
      {step.skip && !done && (
        <Button variant="outline" onClick={onDone}>
          {step.skip}
        </Button>
      )}
    </div>
  )
}

/** rehearsed: the mission's in-page debugger step was solved, which may stand in for the hand-in */
export function UploadStep({ step, onDone, onHint, done, rehearsed }: { step: StepOf<'upload'>; rehearsed?: boolean } & Common) {
  const [msg, setMsg] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [over, setOver] = useState(false)
  const take = async (f: File | undefined) => {
    if (!f) return
    setName(f.name)
    if (f.size > 8 << 20) return setMsg('Way too big. That is not the file.')
    const err = checkUpload(step, new Uint8Array(await f.arrayBuffer()))
    setMsg(err)
    if (!err) onDone()
  }
  return (
    <div className="space-y-4">
      <Rich text={step.intro} className="text-[15px]" />
      {!done && (
        <label
          onDragOver={(e) => {
            e.preventDefault()
            setOver(true)
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault()
            setOver(false)
            void take(e.dataTransfer.files[0])
          }}
          className={cn('flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed p-8 text-sm text-muted-foreground hover:bg-accent', over && 'border-primary bg-primary/5')}
        >
          <Upload className="size-6" />
          <span>Drop your file here, or click to choose it</span>
          <span className="text-xs">It is checked in your browser. Nothing is sent anywhere.</span>
          <input type="file" accept={step.accept} className="hidden" onChange={(e) => void take(e.target.files?.[0])} />
        </label>
      )}
      {msg && !done && <Miss text={`**${name}**: ${msg}`} />}
      {rehearsed && !done && (
        <Button variant="outline" onClick={onDone}>
          No Windows PC? Count the in-page crack and go on
        </Button>
      )}
      {done ? <Win text={step.win} /> : <Hints hints={step.hints} onHint={onHint} />}
    </div>
  )
}

export function SerialStep({ step, onDone, onHint, done }: { step: StepOf<'serial'> } & Common) {
  const handle = useProgress().handle || 'recruit'
  const names = step.names.map((n) => (n === '@handle' ? handle : n))
  const [vals, setVals] = useState<string[]>(() => names.map(() => ''))
  const [checked, setChecked] = useState(false)
  const ok = names.map((n, i) => serialMatches(step, n, vals[i]))
  const submit = () => {
    setChecked(true)
    if (ok.every(Boolean)) onDone()
  }
  return (
    <div className="space-y-4">
      <Rich text={step.intro} className="text-[15px]" />
      <div className="space-y-2 rounded-xl border bg-card p-4">
        {names.map((n, i) => (
          <div key={n} className="flex flex-wrap items-center gap-2">
            <span className="w-40 truncate font-mono text-sm">{n}</span>
            <Input
              value={done ? step.serialFor(n) : vals[i]}
              disabled={done}
              placeholder="serial"
              onChange={(e) => {
                setVals(vals.map((v, j) => (j === i ? e.target.value : v)))
                setChecked(false)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.stopPropagation()
                  submit()
                }
              }}
              className="w-56 font-mono"
              spellCheck={false}
            />
            {(checked || done) && (ok[i] || done ? <Check className="size-4 text-emerald-500" /> : <X className="size-4 text-destructive" />)}
          </div>
        ))}
        {!done && (
          <Button onClick={submit} className="mt-2">
            Check {names.length > 1 ? 'serials' : 'serial'}
          </Button>
        )}
      </div>
      {checked && !done && !ok.every(Boolean) && <Miss text="patchwork tried them in the real program: at least one is refused." />}
      {done ? <Win text={step.win} /> : <Hints hints={step.hints} onHint={onHint} />}
    </div>
  )
}

export function TableStep({ step, onDone, onHint, done }: { step: StepOf<'table'> } & Common) {
  const [vals, setVals] = useState<string[]>(() => step.rows.map((r) => (done ? r.answer : '')))
  const [checked, setChecked] = useState(done)
  const ok = step.rows.map((r, i) => vals[i] === r.answer)
  const right = ok.filter(Boolean).length
  const submit = () => {
    setChecked(true)
    if (ok.every(Boolean)) onDone()
  }
  return (
    <div className="space-y-4">
      <Rich text={step.intro} className="text-[15px]" />
      <div className="rounded-xl border bg-card p-4">
        <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {step.rows.map((r, i) => (
            <label key={r.label} className="flex items-center gap-2">
              <span className="w-36 shrink-0 font-mono text-sm">{r.label}</span>
              <select
                value={vals[i]}
                disabled={done}
                aria-label={`${step.label} ${r.label}`}
                onChange={(e) => {
                  setVals(vals.map((v, j) => (j === i ? e.target.value : v)))
                  setChecked(false)
                }}
                className="h-9 min-w-0 flex-1 rounded-md border bg-background px-2 font-mono text-sm"
              >
                <option value="">?</option>
                {step.options.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
              <span className="w-4">{checked && (ok[i] ? <Check className="size-4 text-emerald-500" /> : <X className="size-4 text-destructive" />)}</span>
            </label>
          ))}
        </div>
        {!done && (
          <Button onClick={submit} className="mt-4">
            Check the table
          </Button>
        )}
      </div>
      {checked && !done && !ok.every(Boolean) && <Miss text={`${right} of ${step.rows.length} are right. Look again at the ones marked with a cross.`} />}
      {done ? <Win text={step.win} /> : <Hints hints={step.hints} onHint={onHint} />}
    </div>
  )
}
