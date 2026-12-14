// The real thing, in the page: one function of a real 64-bit .exe, running in lib/emu64.
// Same layout and keys as x64dbg. It is where a student rehearses before doing it on their own PC.
import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import wasmUrl from 'iced-x86/iced_x86_bg.wasm?url'
import { ArrowDownToLine, Bug, Maximize2, Minimize2, Play, RotateCcw, StepForward, Trash2, Undo2, Wrench } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Emu, R64, assemble64, hex, initIced } from '@/lib/emu64'
import { cn } from '@/lib/utils'
import type { Run64 } from '@/content/types'

interface Props {
  binary: string
  start: number
  view: [number, number]
  canPatch?: boolean
  canFiles?: boolean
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
})

function Key({ children }: { children: string }) {
  return <kbd className="ml-1.5 hidden rounded border bg-muted px-1 font-mono text-[10px] text-muted-foreground sm:inline">{children}</kbd>
}

export default function Debugger64({ binary, start, view, canPatch, canFiles, onRun }: Props) {
  const [file, setFile] = useState<Uint8Array | null>(null)
  const [err, setErr] = useState('')
  const [files, setFiles] = useState<Record<string, Uint8Array>>({})
  const emuRef = useRef<Emu | null>(null)
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  const [bps, setBps] = useState<Set<number>>(new Set())
  const [sel, setSel] = useState(start)
  const [asmOpen, setAsmOpen] = useState(false)
  const [asmText, setAsmText] = useState('')
  const [asmErr, setAsmErr] = useState('')
  const [fill, setFill] = useState(true)
  const [fname, setFname] = useState('Keyfile.dat')
  const [ftext, setFtext] = useState('')
  const box = useRef<HTMLDivElement>(null)
  const ipRow = useRef<HTMLTableRowElement>(null)
  const list = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let alive = true
    Promise.all([fetch(wasmUrl).then((r) => r.arrayBuffer()).then(initIced), fetch(`${import.meta.env.BASE_URL}bin/${binary}`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${binary}: ${r.status}`))))])
      .then(([, buf]) => alive && setFile(new Uint8Array(buf)))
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
      emuRef.current = new Emu(f, { start, files: fs }, patches)
      setSel(start)
      redraw()
    },
    [start],
  )
  useEffect(() => {
    if (file) boot(file, {}, false)
  }, [file, boot])
  // files change in the same click that restarts the machine, so no handler ever sees a stale one
  const changeFiles = (next: Record<string, Uint8Array>) => {
    setFiles(next)
    if (file) boot(file, next, true)
  }
  useEffect(() => () => emuRef.current?.free(), [])
  const [full, setFull] = useState(false)
  useEffect(() => {
    const sync = () => setFull(!!box.current && document.fullscreenElement === box.current)
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])

  const emu = emuRef.current
  const rows = emu ? emu.listing(view[0], view[1]) : []

  useEffect(() => {
    const row = ipRow.current
    const pane = list.current
    if (!row || !pane) return
    if (row.offsetTop < pane.scrollTop + 24 || row.offsetTop + row.offsetHeight > pane.scrollTop + pane.clientHeight - 24) pane.scrollTop = row.offsetTop - pane.clientHeight / 3
  })

  if (err) return <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm">Could not load the program: {err}</div>
  if (!emu || !file) return <div className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">Loading {binary} into the browser CPU…</div>

  const over = emu.status !== 'paused'
  const patched = emu.patches().size > 0

  const after = () => {
    redraw()
    if (emu.status === 'paused') return setSel(emu.rip)
    const clean = new Emu(file, { start, files }, emu.patches())
    clean.run()
    onRun?.(summary(emu, files), summary(clean, files))
    clean.free()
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
  const lastBox = emu.boxes[emu.boxes.length - 1]

  return (
    <div
      ref={box}
      tabIndex={0}
      data-keys
      onKeyDown={onKey}
      className={cn('rounded-xl border bg-card font-mono text-[13px] shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring', full ? 'overflow-auto rounded-none' : 'overflow-hidden')}
    >
      <div className="flex flex-wrap items-center gap-1 border-b bg-muted/40 px-2 py-1.5 font-sans">
        <Bug className="mx-1 size-4 text-primary" />
        <span className="mr-1 font-mono text-xs text-muted-foreground">{binary}</span>
        <Button size="sm" variant="ghost" onClick={restart}>
          <RotateCcw /> Restart<Key>Ctrl+F2</Key>
        </Button>
        <Button size="sm" variant="ghost" onClick={() => act(() => emu.run(bps))} disabled={over}>
          <Play /> Run<Key>F9</Key>
        </Button>
        <Button size="sm" variant="ghost" onClick={() => act(() => emu.stepInto())} disabled={over} title="Step into: follows calls into the program's own functions">
          <ArrowDownToLine /> Into<Key>F7</Key>
        </Button>
        <Button size="sm" variant={over ? 'ghost' : 'default'} onClick={() => act(() => emu.stepOver())} disabled={over}>
          <StepForward /> Step<Key>F8</Key>
        </Button>
        {canPatch && (
          <>
            <Button size="sm" variant="ghost" onClick={openAsm}>
              <Wrench /> Assemble<Key>Space</Key>
            </Button>
            <Button size="sm" variant="ghost" onClick={undo} disabled={!patched}>
              <Undo2 /> Undo patches
            </Button>
          </>
        )}
        {document.fullscreenEnabled && (
          <Button size="sm" variant="ghost" onClick={toggleFull} aria-pressed={full}>
            {full ? <Minimize2 /> : <Maximize2 />} {full ? 'Exit full screen' : 'Full screen'}
            <Key>{full ? 'Esc' : 'F'}</Key>
          </Button>
        )}
        <span
          className={cn(
            'ml-auto rounded px-2 py-0.5 text-xs font-medium',
            emu.status === 'crashed' && 'bg-destructive/15 text-destructive',
            emu.status === 'exited' && 'bg-emerald-500/15 text-emerald-500',
            emu.status === 'paused' && 'bg-amber-500/15 text-amber-500',
          )}
        >
          {emu.status === 'paused' ? 'Paused' : emu.status === 'exited' ? `Exited (code ${emu.exitCode})` : 'Crashed'}
        </span>
      </div>

      <div className="grid md:grid-cols-[1fr_250px]">
        <div ref={list} className={cn('relative min-w-0 overflow-auto border-b md:border-r md:border-b-0', pane)}>
          <table className="w-full border-collapse">
            <tbody>
              {rows.map((r) => {
                const isIp = r.addr === emu.rip && !over
                return (
                  <tr
                    key={r.addr}
                    ref={isIp ? ipRow : undefined}
                    onClick={() => {
                      setSel(r.addr)
                      box.current?.focus()
                    }}
                    onDoubleClick={openAsm}
                    className={cn('cursor-default', r.addr === sel && 'bg-accent', isIp && 'bg-primary/15')}
                  >
                    <td className="w-5 pl-2">
                      <button
                        aria-label="Toggle breakpoint"
                        onClick={(e) => {
                          e.stopPropagation()
                          toggleBp(r.addr)
                        }}
                        className={cn('block size-3 rounded-full border', bps.has(r.addr) ? 'border-red-500 bg-red-500' : 'border-transparent hover:border-muted-foreground')}
                      />
                    </td>
                    <td className={cn('px-1.5 py-0.5 whitespace-nowrap', bps.has(r.addr) ? 'text-red-400' : 'text-muted-foreground')}>
                      {isIp ? '►' : ' '}
                      {hex(r.addr)}
                    </td>
                    <td className="hidden max-w-36 truncate px-1.5 whitespace-nowrap text-muted-foreground xl:table-cell">
                      {r.bytes.map((b, k) => (
                        <span key={k} className={cn(emu.isPatched(r.addr + k) && 'font-semibold text-red-400')}>
                          {hex(b, 2)}{' '}
                        </span>
                      ))}
                    </td>
                    <td
                      className={cn(
                        'px-1.5 whitespace-nowrap',
                        (r.flow === 'jcc' || r.flow === 'jmp') && 'text-yellow-400',
                        (r.flow === 'call' || r.flow === 'ret') && 'text-sky-400',
                        r.bad && 'text-destructive',
                        r.bytes.some((_, k) => emu.isPatched(r.addr + k)) && 'font-semibold text-red-400',
                      )}
                    >
                      {r.text}
                    </td>
                    <td className="hidden px-1.5 whitespace-nowrap text-emerald-400/80 sm:table-cell">{r.comment}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <div className={cn('space-y-px overflow-auto p-2 text-xs', pane)}>
          {R64.map((name, i) => {
            const t = emu.textAt(Number(emu.regs[i]))
            return (
              <div key={name} className="flex gap-2">
                <span className="w-7 text-muted-foreground">{name.toUpperCase()}</span>
                <span className={cn(emu.changed.has(i) && 'font-semibold text-red-400')}>{hex(emu.regs[i], 16)}</span>
                {t && <span className="truncate text-emerald-400/80" title={t}>"{t}"</span>}
              </div>
            )
          })}
          <div className="flex gap-2 border-b pb-1.5">
            <span className="w-7 text-muted-foreground">RIP</span>
            <span>{hex(emu.rip, 16)}</span>
          </div>
          <div className="pt-1 font-sans text-[11px] text-muted-foreground">Flags (double-click to flip)</div>
          <div className="flex gap-3">
            {(['zf', 'cf', 'sf', 'of'] as const).map((f) => (
              <span key={f} onDoubleClick={() => flip(f)} className="cursor-pointer rounded px-1 select-none hover:bg-accent" title="Double-click to flip">
                <span className="text-muted-foreground">{f.toUpperCase()}</span> {emu[f] ? 1 : 0}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="min-h-8 border-t bg-muted/30 px-3 py-1.5 font-sans text-sm">
        {preview && <span className={cn('mr-2 font-mono font-semibold', preview.includes('not') ? 'text-muted-foreground' : 'text-emerald-500')}>{preview}.</span>}
        <span className={cn(emu.status === 'crashed' && 'text-destructive')}>{emu.note}</span>
      </div>

      <Tabs defaultValue="out" className="gap-0 border-t font-sans">
        <TabsList className="m-1.5">
          <TabsTrigger value="out">Program output</TabsTrigger>
          <TabsTrigger value="api">Windows calls ({emu.calls.length})</TabsTrigger>
          {canFiles && <TabsTrigger value="files">Files ({Object.keys(files).length})</TabsTrigger>}
          <TabsTrigger value="stack">Stack</TabsTrigger>
        </TabsList>
        <TabsContent value="out" className="px-3 pb-3">
          {lastBox ? (
            <div className="inline-block overflow-hidden rounded-md border bg-background shadow">
              <div className="bg-muted px-3 py-1 text-xs text-muted-foreground">{lastBox.title}</div>
              <div className="px-4 py-3 text-sm">{lastBox.text}</div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Nothing shown yet. The program's message boxes appear here.</p>
          )}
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
                <span className="min-w-0 flex-1 truncate">{dec(d)}</span>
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
        <TabsContent value="stack" className="px-3 pb-3">
          <div className="font-mono text-xs">
            {stack.map((s) => (
              <div key={s.a} className="flex gap-3">
                <span className="text-muted-foreground">{hex(s.a, 16)}</span>
                <span>{hex(s.v, 16)}</span>
                <span className="text-emerald-400/80">{emu.textAt(Number(s.v)) && `"${emu.textAt(Number(s.v))}"`}</span>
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
