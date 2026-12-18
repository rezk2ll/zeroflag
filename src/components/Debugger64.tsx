// The real thing, in the page: one function of a real 64-bit .exe, running in lib/emu64.
// Same layout and keys as x64dbg. It is where a student rehearses before doing it on their own PC.
import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import wasmUrl from 'iced-x86/iced_x86_bg.wasm?url'
import { Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Emu, R64, assemble64, hex, initIced } from '@/lib/emu64'
import { parseBytes } from '@/components/HexEditor'
import { fetchBin } from '@/lib/bin'
import { jumpGutter, type Cell } from '@/lib/jumps'
import { usePageKeys } from '@/lib/fkeys'
import { cn } from '@/lib/utils'
import type { Run64 } from '@/content/types'

interface Props {
  binary: string
  start: number
  view: [number, number]
  /** a second stretch of code shown under the first, such as an empty corner to write into */
  cave?: [number, number]
  /** shows a memory dump tab opened at this address; with canPatch its bytes can be edited */
  dump?: number
  canPatch?: boolean
  /** the program's folder at the first start */
  files?: Record<string, number[]>
  canFiles?: boolean
  /** text boxes of the program's window, by control id: what GetDlgItemTextA reads */
  fields?: { id: number; label: string }[]
  /** buttons pressed once the program's window is up */
  clicks?: { id: number; type?: Record<number, string> }[]
  /** called when a run ends: `live` is what the student just saw, `clean` is the same program and files run from scratch */
  onRun?: (live: Run64, clean: Run64) => void
}

const enc = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0) & 0xff)
const dec = (b: Uint8Array) => Array.from(b, (c) => String.fromCharCode(c)).join('')
const summary = (e: Emu, files: Record<string, Uint8Array>): Run64 => ({
  status: e.status,
  boxes: e.boxes.map((b) => b.text),
  exitCode: e.exitCode,
  patched: e.patches().size > 0,
  hasFiles: Object.keys(files).length > 0,
  before: files,
  drawn: e.drawn,
  lists: [...e.windows.values()].filter((w) => w.cls.toUpperCase() === 'LISTBOX').map((w) => w.items),
  title: e.windows.values().next().value?.text ?? '',
})

function Cmd({ k, label, main, ...rest }: { k?: string; label: string; main?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...rest}
      className={cn('flex items-center gap-1.5 px-2 py-1 whitespace-nowrap disabled:opacity-40', main ? 'bg-primary font-bold text-primary-foreground enabled:hover:bg-primary/90' : 'enabled:hover:bg-accent')}
    >
      {k && <kbd className={cn('border px-1 text-[11px]', main ? 'border-primary-foreground/50' : 'text-muted-foreground')}>{k}</kbd>}
      {label}
    </button>
  )
}

const LANE = 9
/** box-drawing glyphs leave gaps between table rows, so the arrows are drawn as lines that fill the row's height */
function Gutter({ cells }: { cells: Cell[] }) {
  return (
    <td aria-hidden="true" className="relative p-0" style={{ width: cells.length * LANE + 4, minWidth: cells.length * LANE + 4 }}>
      <svg className="absolute inset-0 h-full w-full overflow-visible" strokeWidth={1.5}>
        {cells.map((c, k) => {
          if (c.ch === ' ') return null
          const [x0, x, x1] = [k * LANE, k * LANE + LANE / 2, (k + 1) * LANE]
          const tone = c.hot ? 'blink stroke-primary fill-primary' : 'stroke-faint fill-faint'
          return (
            <g key={k} className={tone}>
              {'│┼└┴'.includes(c.ch) && <line x1={x} x2={x} y1="0" y2="50%" />}
              {'│┼┌┬'.includes(c.ch) && <line x1={x} x2={x} y1="50%" y2="100%" />}
              {'┌└'.includes(c.ch) && <line x1={x} x2={x1} y1="50%" y2="50%" />}
              {'─┼┬┴'.includes(c.ch) && <line x1={x0} x2={x1} y1="50%" y2="50%" />}
              {c.ch === '►' && (
                <svg x={x0} y="50%" overflow="visible">
                  <path d="M0,-4 L8,0 L0,4 Z" strokeWidth={0} />
                </svg>
              )}
            </g>
          )
        })}
      </svg>
    </td>
  )
}

const FLAGS = [
  ['zf', 'zero'],
  ['cf', 'carry'],
  ['sf', 'sign'],
  ['of', 'overflow'],
] as const

export default function Debugger64({ binary, start, view, cave, dump, canPatch, canFiles, files: initialFiles, fields, clicks, onRun }: Props) {
  const [file, setFile] = useState<Uint8Array | null>(null)
  const [err, setErr] = useState('')
  const [startFiles] = useState(() => Object.fromEntries(Object.entries(initialFiles ?? {}).map(([n, b]) => [n, Uint8Array.from(b)])))
  const [files, setFiles] = useState<Record<string, Uint8Array>>(startFiles)
  const [typed, setTyped] = useState<Record<number, string>>({})
  const typedRef = useRef(typed)
  const emuRef = useRef<Emu | null>(null)
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  const [bps, setBps] = useState<Set<number>>(new Set())
  const [sel, setSel] = useState(start)
  const [asmOpen, setAsmOpen] = useState(false)
  const [asmText, setAsmText] = useState('')
  const [asmErr, setAsmErr] = useState('')
  const [fill, setFill] = useState(true)
  const [dumpAt, setDumpAt] = useState(dump ?? 0)
  const [dumpGo, setDumpGo] = useState('')
  const [dumpPut, setDumpPut] = useState('')
  const [dumpNote, setDumpNote] = useState('')
  const [fname, setFname] = useState('Keyfile.dat')
  const [ftext, setFtext] = useState('')
  const box = useRef<HTMLDivElement>(null)
  usePageKeys(box)
  const ipRow = useRef<HTMLTableRowElement>(null)
  const list = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let alive = true
    Promise.all([fetch(wasmUrl).then((r) => r.arrayBuffer()).then(initIced), fetchBin(binary)])
      .then(([, data]) => alive && setFile(data))
      .catch((e: Error) => alive && setErr(e.message))
    return () => {
      alive = false
    }
  }, [binary])

  // a fresh machine: same program, same patches, same files
  const boot = useCallback(
    (f: Uint8Array, fs: Record<string, Uint8Array>, keepPatches: boolean) => {
      const patches = keepPatches ? emuRef.current?.patches() : undefined
      emuRef.current?.free()
      emuRef.current = new Emu(f, { start, files: fs, fields: typedRef.current, clicks }, patches)
      setSel(start)
      redraw()
    },
    [start, clicks],
  )
  useEffect(() => {
    if (file) boot(file, startFiles, false)
  }, [file, boot])
  // files change in the same click that restarts the machine, so no handler ever sees a stale one
  const changeFiles = (next: Record<string, Uint8Array>) => {
    setFiles(next)
    if (file) boot(file, next, true)
  }
  // typing in the program's window starts the check again with the new text
  const type = (id: number, text: string) => {
    typedRef.current = { ...typedRef.current, [id]: text }
    setTyped(typedRef.current)
    if (file) boot(file, files, true)
  }
  useEffect(() => () => emuRef.current?.free(), [])
  const [full, setFull] = useState(false)
  useEffect(() => {
    const sync = () => setFull(!!box.current && document.fullscreenElement === box.current)
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])

  const emu = emuRef.current
  const rows = emu ? [...emu.listing(view[0], view[1]), ...(cave ? emu.listing(cave[0], cave[1]) : [])] : []

  // keep the current instruction in view, but only when it moved: otherwise any click in a listing the student
  // had scrolled away would jump it back
  const shownIp = useRef<number | null>(null)
  useEffect(() => {
    const row = ipRow.current
    const pane = list.current
    if (!row || !pane || !emu) return
    if (shownIp.current === emu.rip) return
    shownIp.current = emu.rip
    if (row.offsetTop < pane.scrollTop + 24 || row.offsetTop + row.offsetHeight > pane.scrollTop + pane.clientHeight - 24) pane.scrollTop = row.offsetTop - pane.clientHeight / 3
  })

  if (err) return <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm">Could not load the program: {err}</div>
  if (!emu || !file) return <div className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">Loading {binary} into the browser CPU…</div>

  const over = emu.status !== 'paused'
  const patched = emu.patches().size > 0

  const after = () => {
    redraw()
    if (emu.status === 'paused') return setSel(emu.rip)
    const clean = new Emu(file, { start, files, fields: typedRef.current, clicks }, emu.patches())
    clean.run()
    onRun?.(summary(emu, files), summary(clean, files))
    clean.free()
    // like a real disk: what the program wrote is there on the next run
    if (canFiles) setFiles(emu.files)
  }
  const act = (f: () => void) => {
    if (over) return
    f()
    after()
  }
  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void box.current?.requestFullscreen().catch(() => {})
  }
  const pane = full ? 'max-h-[62dvh]' : 'max-h-[380px]'
  // the instruction matters more than its bytes: they only get a column when the debugger itself is wide
  const bytesCol = '@5xl:table-cell'
  const restart = () => boot(file, files, true)
  const undo = () => boot(file, files, false)
  const toggleBp = (a: number) =>
    setBps((old) => {
      const n = new Set(old)
      if (!n.delete(a)) n.add(a)
      return n
    })
  const openAsm = () => {
    if (!canPatch) return
    const i = emu.decode(sel)
    setAsmText(i.bad ? '' : i.text.replace(/qword ptr |dword ptr /, ''))
    setAsmErr('')
    setFill(true)
    setAsmOpen(true)
  }
  const doAsm = () => {
    const out = assemble64(sel, asmText)
    if (typeof out === 'string') return setAsmErr(out)
    emu.patch(sel, out, fill)
    setAsmOpen(false)
    redraw()
  }
  const onKey = (e: React.KeyboardEvent) => {
    if (asmOpen || (e.target as HTMLElement).tagName === 'INPUT' || (e.target as HTMLElement).tagName === 'TEXTAREA') return
    const k = e.key
    if (k === 'F7') act(() => emu.stepInto())
    else if (k === 'f' && !e.ctrlKey && !e.metaKey && !e.altKey) toggleFull()
    else if (k === 'F8') act(() => emu.stepOver())
    else if (k === 'F9') act(() => emu.run(bps))
    else if (k === 'F2' && e.ctrlKey) restart()
    else if (k === 'F2') toggleBp(sel)
    else if (k === ' ') openAsm()
    else if (k === 'ArrowDown' || k === 'ArrowUp') {
      const n = rows[rows.findIndex((r) => r.addr === sel) + (k === 'ArrowDown' ? 1 : -1)]
      if (n) setSel(n.addr)
    } else return
    e.preventDefault()
  }

  const cur = emu.decode(emu.rip)
  const preview = over ? '' : cur.flow === 'jcc' ? (emu.cond(cur.cc) ? 'Jump is taken' : 'Jump is not taken') : cur.flow === 'jmp' ? 'Jump is taken' : ''
  const gutter = jumpGutter(rows, preview === 'Jump is taken' ? emu.rip : null)
  const flip = (f: 'zf' | 'cf' | 'sf' | 'of') => {
    emu[f] = !emu[f]
    emu.note = `You flipped ${f.toUpperCase()} by hand. That lasts for this run only.`
    redraw()
  }
  const rsp = Number(emu.regs[4])
  const stack = Array.from({ length: 8 }, (_, k) => {
    try {
      return { a: rsp + k * 8, v: emu.read(rsp + k * 8, 8) }
    } catch {
      return null
    }
  }).filter((x) => x !== null)
  const peek = (a: number) => {
    try {
      return Number(emu.read(a, 1))
    } catch {
      return null
    }
  }
  const goDump = () => {
    const n = parseInt(dumpGo.trim().replace(/^0x/i, ''), 16)
    if (!/^(0x)?[0-9a-f]+$/i.test(dumpGo.trim()) || peek(n) === null) return setDumpNote(`Nothing is mapped at ${dumpGo || '(empty)'}.`)
    setDumpAt(n)
    setDumpNote('')
  }
  const poke = (b: number[] | Uint8Array | null) => {
    if (!b || !b.length) return setDumpNote('Type text, or bytes as hex pairs like 00 00.')
    try {
      emu.poke(dumpAt, Array.from(b))
    } catch (e) {
      return setDumpNote((e as Error).message)
    }
    setDumpNote(`Wrote ${b.length} bytes at ${hex(dumpAt)}. What the program already read stays read: restart to see the change from the start.`)
    redraw()
  }
  // a program you click through (Register, then About) tells its story in several boxes: show them all, in order
  const shownBoxes = clicks ? emu.boxes : emu.boxes.slice(-1)
  const mainWin = emu.windows.values().next().value
  const listWins = [...emu.windows.values()].filter((w) => w.cls.toUpperCase() === 'LISTBOX')

  return (
    <div
      ref={box}
      tabIndex={0}
      data-keys
      onKeyDown={onKey}
      className={cn('@container border bg-card font-mono text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-ring', full ? 'overflow-auto' : 'overflow-hidden')}
    >
      <div className="flex flex-wrap items-center gap-1 border-b bg-muted/40 px-2 py-1.5 text-xs">
        <span className="mr-2 text-muted-foreground">{binary}</span>
        <Cmd k="F9" label="run" onClick={() => act(() => emu.run(bps))} disabled={over} />
        <Cmd k="F7" label="into" onClick={() => act(() => emu.stepInto())} disabled={over} title="Step into: follows calls into the program's own functions" />
        <Cmd k="F8" label="step" main={!over} onClick={() => act(() => emu.stepOver())} disabled={over} />
        <Cmd k="F2" label="breakpoint" onClick={() => toggleBp(sel)} aria-pressed={bps.has(sel)} title={`Breakpoint on ${hex(sel)}`} />
        <Cmd k="^F2" label="restart" onClick={restart} />
        {canPatch && (
          <>
            <Cmd k="␣" label="assemble" onClick={openAsm} />
            <Cmd label="undo patches" onClick={undo} disabled={!patched} />
          </>
        )}
        {document.fullscreenEnabled && <Cmd k={full ? 'Esc' : 'F'} label={full ? 'exit full screen' : 'full screen'} onClick={toggleFull} aria-pressed={full} />}
        <span role="status" className={cn('ml-auto px-2 font-bold uppercase', emu.status === 'crashed' ? 'text-destructive' : emu.status === 'exited' ? 'text-good' : 'text-primary')}>
          ■ {emu.status === 'paused' ? 'paused' : emu.status === 'exited' ? `exited · code ${emu.exitCode}` : 'crashed'}
        </span>
      </div>

      <div className="grid md:grid-cols-[minmax(0,1fr)_270px]">
        <div ref={list} className={cn('relative min-w-0 overflow-auto border-b md:border-r md:border-b-0', pane)}>
          <table className="w-full border-collapse">
            <thead className="sticky top-0 z-10 bg-card text-left text-[11px] text-muted-foreground">
              <tr className="border-b">
                <th className="w-5">
                  <span className="sr-only">Breakpoint</span>
                </th>
                <th className="w-0">
                  <span className="sr-only">Jumps</span>
                </th>
                <th className="px-1.5 py-1 font-normal">address</th>
                <th className={cn('hidden px-1.5 font-normal', bytesCol)}>bytes</th>
                <th className="px-1.5 font-normal">instruction</th>
                <th className="hidden px-1.5 font-normal @2xl:table-cell">comment</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, n) => {
                const isIp = r.addr === emu.rip && !over
                return (
                  <tr
                    key={r.addr}
                    ref={isIp ? ipRow : undefined}
                    onClick={() => {
                      setSel(r.addr)
                      box.current?.focus({ preventScroll: true })
                    }}
                    onDoubleClick={openAsm}
                    className={cn('cursor-default', r.addr === sel && !isIp && 'bg-accent', isIp && 'bg-primary/10 shadow-[inset_3px_0_0_var(--primary)]')}
                  >
                    <td className="w-5 pl-2">
                      <button
                        aria-label="Toggle breakpoint"
                        aria-pressed={bps.has(r.addr)}
                        onClick={(e) => {
                          e.stopPropagation()
                          toggleBp(r.addr)
                        }}
                        className={cn('block size-3 rounded-full border', bps.has(r.addr) ? 'border-destructive bg-destructive' : 'border-transparent hover:border-muted-foreground')}
                      />
                    </td>
                    <Gutter cells={gutter[n]} />
                    <td className={cn('px-1.5 py-1 whitespace-nowrap', isIp ? 'font-bold text-primary' : bps.has(r.addr) ? 'text-destructive' : 'text-muted-foreground')}>
                      {isIp ? '►' : ' '}
                      {hex(r.addr)}
                    </td>
                    <td className={cn('hidden max-w-[25ch] min-w-[25ch] px-1.5 text-muted-foreground', bytesCol)}>
                      {r.bytes.map((b, k) => (
                        <span key={k} className={cn(emu.isPatched(r.addr + k) && 'font-bold text-destructive')}>
                          {hex(b, 2)}{' '}
                        </span>
                      ))}
                    </td>
                    <td
                      className={cn(
                        'px-1.5 whitespace-nowrap',
                        isIp && 'text-heading',
                        (r.flow === 'jcc' || r.flow === 'jmp') && 'text-primary',
                        (r.flow === 'call' || r.flow === 'ret') && 'text-call',
                        r.bad && 'text-destructive',
                        r.bytes.some((_, k) => emu.isPatched(r.addr + k)) && 'font-bold text-destructive',
                      )}
                    >
                      {r.text}
                    </td>
                    <td className="hidden min-w-[18ch] px-1.5 text-good @2xl:table-cell">{r.comment && `; ${r.comment}`}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <div className={cn('space-y-px overflow-auto p-2 text-xs', pane)}>
          <div className="mb-1 text-[11px] text-muted-foreground">─── registers ───</div>
          {R64.map((name, i) => {
            const t = emu.textAt(Number(emu.regs[i]))
            return (
              <div key={name} className="flex flex-wrap gap-x-2">
                <span className="w-7 text-muted-foreground">{name.toUpperCase()}</span>
                <span className={cn(emu.changed.has(i) ? 'font-bold text-destructive' : 'text-heading')}>{hex(emu.regs[i], 16)}</span>
                {t && <span className="pl-9 break-all text-good">"{t}"</span>}
              </div>
            )
          })}
          <div className="flex gap-2 border-b pb-1.5">
            <span className="w-7 text-muted-foreground">RIP</span>
            <span className="text-primary">{hex(emu.rip, 16)}</span>
          </div>
          <div className="pt-1.5 text-[11px] text-muted-foreground">─── flags · click to flip ───</div>
          <div className="grid grid-cols-2 gap-1">
            {FLAGS.map(([f, meaning]) => (
              <button
                key={f}
                aria-pressed={emu[f]}
                onClick={() => flip(f)}
                className={cn('flex items-baseline gap-1.5 border px-1.5 py-0.5 text-left', emu[f] ? 'border-primary text-primary' : 'text-muted-foreground hover:text-foreground')}
              >
                <span className="font-bold">{f.toUpperCase()}</span>
                <span>{emu[f] ? 1 : 0}</span>
                <span className="text-[10px]">{meaning}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div aria-live="polite" className="min-h-8 border-t bg-muted/30 px-3 py-1.5 text-sm">
        <span className="mr-2 text-primary">&gt;</span>
        {preview && <span className={cn('font-bold', preview.includes('not') ? 'text-muted-foreground' : 'text-good')}>{preview}.</span>}
        {preview && ' '}
        <span className={cn(emu.status === 'crashed' && 'text-destructive')}>{emu.note}</span>
      </div>

      {fields && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t px-3 py-2 text-sm">
          <span className="text-muted-foreground">program window:</span>
          {fields.map((f) => (
            <label key={f.id} className="flex items-center gap-2">
              {f.label}
              <Input value={typed[f.id] ?? ''} onChange={(e) => type(f.id, e.target.value)} className="h-7 w-44" spellCheck={false} autoComplete="off" />
            </label>
          ))}
        </div>
      )}

      <Tabs defaultValue="out" className="gap-0 border-t">
        <TabsList className="m-1.5 h-auto gap-1 bg-transparent p-0">
          {[
            ['out', 'output'],
            ['api', `windows calls (${emu.calls.length})`],
            ...(canFiles ? [['files', `files (${Object.keys(files).length})`]] : []),
            ...(dump !== undefined ? [['dump', 'dump']] : []),
            ['stack', 'stack'],
          ].map(([v, label]) => (
            <TabsTrigger
              key={v}
              value={v}
              className="flex-none rounded-none border-0 px-1.5 py-0.5 text-xs text-muted-foreground shadow-none data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-none dark:data-[state=active]:border-0 dark:data-[state=active]:bg-transparent"
            >
              [{label}]
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="out" className="flex flex-wrap items-start gap-3 px-3 pb-3">
          {clicks && mainWin && (
            <div className="min-w-64 border-[3px] border-double border-foreground/60 bg-background text-sm">
              <div className="bg-foreground/15 px-2 py-0.5 text-xs text-heading">{mainWin.text}</div>
              <div className="flex gap-3 p-2">
                {listWins.map((w, k) => (
                  <ol key={k} className="min-h-16 w-32 border px-1.5 py-1 text-xs">
                    {w.items.map((t, j) => (
                      <li key={j}>{t}</li>
                    ))}
                  </ol>
                ))}
              </div>
              {[...emu.windows.values()]
                .filter((w) => w.cls.toUpperCase() === 'STATIC' && w.id && w.text)
                .map((w, k) => (
                  <p key={`s${k}`} className="px-2 pb-2 text-xs text-heading">
                    {w.text}
                  </p>
                ))}
              {emu.drawn.map((t, k) => (
                <p key={k} className="px-2 pb-2 text-xs text-red-500">
                  {t}
                </p>
              ))}
            </div>
          )}
          {shownBoxes.length
            ? shownBoxes.map((box, k) => (
                <div key={k} role="alert" className="inline-block min-w-64 border-[3px] border-double border-foreground/60 bg-background">
                  <div className="flex justify-between gap-4 bg-foreground/15 px-2 py-0.5 text-xs text-heading">
                    <span>
                      {shownBoxes.length > 1 && <span className="text-muted-foreground">{k + 1}/{shownBoxes.length} </span>}
                      {box.title}
                    </span>
                    <span aria-hidden="true">[x]</span>
                  </div>
                  <div className="px-4 py-3 text-sm text-heading">{box.text}</div>
                  <div aria-hidden="true" className="pb-2 text-center text-xs">
                    [ <span className="text-primary">OK</span> ]
                  </div>
                </div>
              ))
            : !clicks && <p className="text-sm text-muted-foreground">Nothing shown yet. The program's message boxes appear here.</p>}
          {shownBoxes.length > 1 && <p className="w-full text-xs text-muted-foreground">The program showed {shownBoxes.length} message boxes, in this order.</p>}
        </TabsContent>
        <TabsContent value="api" className="px-3 pb-3">
          {emu.calls.length ? (
            <ol className="space-y-0.5 font-mono text-xs">
              {emu.calls.map((c, k) => (
                <li key={k}>{c}</li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-muted-foreground">Every Windows function the program calls is listed here, with what it answered.</p>
          )}
        </TabsContent>
        {canFiles && (
          <TabsContent value="files" className="space-y-2 px-3 pb-3">
            <p className="text-sm text-muted-foreground">Files in the program's folder. Changing them restarts the program.</p>
            {Object.entries(files).map(([n, d]) => (
              <div key={n} className="flex items-center gap-2 rounded-md border px-2 py-1 font-mono text-xs">
                <span className="font-semibold">{n}</span>
                <span className="text-muted-foreground">{d.length} bytes</span>
                <span className="min-w-0 flex-1 truncate">{/^[\x20-\x7e\r\n\t]*$/.test(dec(d)) ? dec(d) : Array.from(d, (b) => b.toString(16).padStart(2, '0').toUpperCase()).join(' ')}</span>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Delete ${n}`}
                  onClick={() => {
                    const rest = { ...files }
                    delete rest[n]
                    changeFiles(rest)
                  }}
                >
                  <Trash2 />
                </Button>
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              <Input value={fname} onChange={(e) => setFname(e.target.value)} className="w-40 font-mono" placeholder="file name" spellCheck={false} />
              <Input value={ftext} onChange={(e) => setFtext(e.target.value)} className="min-w-48 flex-1 font-mono" placeholder="what is in the file" spellCheck={false} />
              <Button size="sm" disabled={!fname.trim()} onClick={() => changeFiles({ ...files, [fname.trim()]: enc(ftext) })}>
                Save file
              </Button>
            </div>
          </TabsContent>
        )}
        {dump !== undefined && (
          <TabsContent value="dump" className="space-y-2 px-3 pb-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Input value={dumpGo} onChange={(e) => setDumpGo(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && goDump()} className="h-7 w-36 font-mono text-xs" placeholder="address" spellCheck={false} aria-label="Dump address" />
              <Button size="sm" variant="outline" className="h-7" onClick={goDump}>
                Go to
              </Button>
            </div>
            <div className="overflow-x-auto font-mono text-xs leading-5">
              {Array.from({ length: 6 }, (_, r) => dumpAt + r * 16).map((a) => (
                <div key={a} className="flex gap-3 whitespace-pre">
                  <span className="text-muted-foreground">{hex(a, 16)}</span>
                  <span>
                    {Array.from({ length: 16 }, (_, k) => {
                      const b = peek(a + k)
                      return (
                        <span key={k} className={cn(emu.isPatched(a + k) && 'font-bold text-destructive')}>
                          {b === null ? '??' : b.toString(16).padStart(2, '0').toUpperCase()}
                          {k < 15 ? ' ' : ''}
                        </span>
                      )
                    })}
                  </span>
                  <span className="text-good">{Array.from({ length: 16 }, (_, k) => peek(a + k)).map((b) => (b !== null && b >= 0x20 && b < 0x7f ? String.fromCharCode(b) : '.')).join('')}</span>
                </div>
              ))}
            </div>
            {canPatch && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span>
                  edit at <span className="text-primary">{hex(dumpAt)}</span>
                </span>
                <Input value={dumpPut} onChange={(e) => setDumpPut(e.target.value)} className="h-7 min-w-48 flex-1 font-mono text-xs" placeholder="text, or hex bytes" spellCheck={false} aria-label="Bytes to write" />
                <Button size="sm" variant="outline" className="h-7" onClick={() => poke(enc(dumpPut))}>
                  Write text
                </Button>
                <Button size="sm" variant="outline" className="h-7" onClick={() => poke(parseBytes(dumpPut))}>
                  Write hex
                </Button>
              </div>
            )}
            {dumpNote && <p className="text-xs text-muted-foreground">{dumpNote}</p>}
          </TabsContent>
        )}
        <TabsContent value="stack" className="px-3 pb-3">
          <div className="font-mono text-xs">
            {stack.map((s) => (
              <div key={s.a} className="flex gap-3">
                <span className="text-muted-foreground">{hex(s.a, 16)}</span>
                <span>{hex(s.v, 16)}</span>
                <span className="text-good">{emu.textAt(Number(s.v)) && `"${emu.textAt(Number(s.v))}"`}</span>
              </div>
            ))}
          </div>
        </TabsContent>
      </Tabs>

      <Dialog open={asmOpen} onOpenChange={setAsmOpen}>
        <DialogContent container={full ? box.current : undefined}>
          <DialogHeader>
            <DialogTitle>Assemble at {hex(sel)}</DialogTitle>
            <DialogDescription>Type the new instruction. Numbers are hex, as in x64dbg.</DialogDescription>
          </DialogHeader>
          <Input autoFocus value={asmText} onChange={(e) => setAsmText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && doAsm()} className="font-mono" spellCheck={false} />
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={fill} onChange={(e) => setFill(e.target.checked)} />
            Fill with NOPs
          </label>
          {asmErr && <p className="text-sm text-destructive">{asmErr}</p>}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setAsmOpen(false)}>
              Cancel
            </Button>
            <Button onClick={doAsm}>OK</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
