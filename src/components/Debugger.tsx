// A small debugger in the page, laid out like x64dbg: code in the middle, registers and flags on the right,
// the same keys (F2 breakpoint, F8 step, F9 run, Space assemble). It runs the trainer CPU from lib/sim.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Bug, Play, RotateCcw, StepForward, Undo2, Wrench } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { usePageKeys } from '@/lib/fkeys'
import { cn } from '@/lib/utils'
import { REGS, assemble, decode, disassemble, h, patch, reset, step, type SimProgram, type SimState } from '@/lib/sim'

interface Props {
  program: SimProgram
  canPatch?: boolean
  pseudo?: string
  /** called after every change, so the mission can check its goal */
  onChange?: (s: SimState, p: SimProgram) => void
}

function Key({ children }: { children: string }) {
  return <kbd className="ml-1.5 rounded border bg-muted px-1 font-mono text-[10px] text-muted-foreground">{children}</kbd>
}

export function Debugger({ program, canPatch, pseudo, onChange }: Props) {
  const [prog, setProg] = useState(program)
  const [sim, setSim] = useState(() => reset(program))
  const [prev, setPrev] = useState<SimState | null>(null)
  const [bps, setBps] = useState<Set<number>>(new Set())
  const [sel, setSel] = useState(program.base)
  const [asmOpen, setAsmOpen] = useState(false)
  const [asmText, setAsmText] = useState('')
  const [asmErr, setAsmErr] = useState('')
  const [fill, setFill] = useState(true)
  const box = useRef<HTMLDivElement>(null)
  usePageKeys(box)

  const rows = useMemo(() => disassemble(prog), [prog])
  const patched = prog.bytes.some((b, i) => b !== program.bytes[i])
  const over = sim.status === 'done' || sim.status === 'crashed'

  useEffect(() => {
    onChange?.(sim, prog)
  }, [sim, prog, onChange])

  const apply = useCallback((next: SimState, before: SimState) => {
    setPrev(before)
    setSim(next)
    setSel(next.ip)
  }, [])

  const doStep = useCallback(() => {
    if (!over) apply(step(prog, sim), sim)
  }, [apply, over, prog, sim])

  const doRun = useCallback(() => {
    if (over) return
    let s = step(prog, sim)
    while (s.status === 'running' && !bps.has(s.ip)) s = step(prog, s)
    apply(s, sim)
  }, [apply, bps, over, prog, sim])

  const doRestart = useCallback(() => {
    setPrev(null)
    setSim(reset(prog))
    setSel(prog.base)
  }, [prog])

  const toggleBp = useCallback((addr: number) => {
    setBps((old) => {
      const n = new Set(old)
      if (!n.delete(addr)) n.add(addr)
      return n
    })
  }, [])

  const openAsm = useCallback(() => {
    if (!canPatch) return
    const d = decode(prog, sel)
    setAsmText(d.kind === 'bad' ? '' : d.text.replace(/h\b/g, ''))
    setAsmErr('')
    setFill(true)
    setAsmOpen(true)
  }, [canPatch, prog, sel])

  const doAsm = () => {
    const out = assemble(prog, sel, asmText)
    if (typeof out === 'string') return setAsmErr(out)
    if (sel - prog.base + out.length > prog.bytes.length) return setAsmErr("That doesn't fit before the end of the code.")
    setProg(patch(prog, sel, out, fill))
    setAsmOpen(false)
  }

  const undo = () => {
    setProg(program)
    setPrev(null)
    setSim(reset(program))
    setSel(program.base)
  }

  const onKey = (e: React.KeyboardEvent) => {
    if (asmOpen) return
    const k = e.key
    if (k === 'F8' || k === 'F7') doStep()
    else if (k === 'F9') doRun()
    else if (k === 'F2' && e.ctrlKey) doRestart()
    else if (k === 'F2') toggleBp(sel)
    else if (k === ' ') openAsm()
    else if (k === 'ArrowDown' || k === 'ArrowUp') {
      const i = rows.findIndex((r) => r.addr === sel)
      const n = rows[i + (k === 'ArrowDown' ? 1 : -1)]
      if (n) setSel(n.addr)
    } else return
    e.preventDefault()
  }

  // what x64dbg prints under the code: will the jump at the current line be taken?
  const cur = decode(prog, sim.ip)
  let preview = ''
  if (!over && cur.kind === 'jcc') {
    const op = cur.bytes[0]
    const taken = op === 0x74 ? sim.zf : op === 0x75 ? !sim.zf : op === 0x7c ? sim.sf : !sim.sf
    preview = taken ? 'Jump is taken' : 'Jump is not taken'
  } else if (!over && cur.kind === 'jump') preview = 'Jump is taken'

  const flip = (f: 'zf' | 'sf') => setSim({ ...sim, [f]: !sim[f], note: `You flipped ${f.toUpperCase()} by hand. That lasts for this run only.` })
  const lastBox = sim.output[sim.output.length - 1]

  return (
    <div
      ref={box}
      tabIndex={0}
      data-keys
      onKeyDown={onKey}
      className="overflow-hidden rounded-xl border bg-card font-mono text-[13px] shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="flex flex-wrap items-center gap-1.5 border-b bg-muted/40 px-2 py-1.5 font-sans">
        <Bug className="mx-1 size-4 text-primary" />
        <Button size="sm" variant="ghost" onClick={doRestart}>
          <RotateCcw /> Restart<Key>Ctrl+F2</Key>
        </Button>
        <Button size="sm" variant="ghost" onClick={doRun} disabled={over}>
          <Play /> Run<Key>F9</Key>
        </Button>
        <Button size="sm" variant={over ? 'ghost' : 'default'} onClick={doStep} disabled={over}>
          <StepForward /> Step<Key>F8</Key>
        </Button>
        {canPatch && (
          <>
            <span className="mx-1 h-5 w-px bg-border" />
            <Button size="sm" variant="ghost" onClick={openAsm}>
              <Wrench /> Assemble<Key>Space</Key>
            </Button>
            <Button size="sm" variant="ghost" onClick={undo} disabled={!patched}>
              <Undo2 /> Undo patches
            </Button>
          </>
        )}
        <span
          className={cn(
            'ml-auto rounded border border-current px-2 py-0.5 text-xs font-medium',
            sim.status === 'crashed' && 'text-destructive',
            sim.status === 'done' && 'text-emerald-500',
            (sim.status === 'ready' || sim.status === 'running') && 'text-amber-500',
          )}
        >
          {sim.status === 'ready' ? 'Paused at start' : sim.status === 'running' ? 'Paused' : sim.status === 'done' ? 'Finished' : 'Crashed'}
        </span>
      </div>

      <div className="grid md:grid-cols-[1fr_210px]">
        <div className="min-w-0 overflow-x-auto border-b md:border-r md:border-b-0">
          <table className="w-full border-collapse">
            <tbody>
              {rows.map((r) => {
                const isIp = r.addr === sim.ip && !over
                const off = r.addr - prog.base
                // grey on the amber tint of the current line is too faint to read
                const quiet = isIp ? 'text-foreground' : 'text-muted-foreground'
                return (
                  <tr
                    key={r.addr}
                    onClick={() => {
                      setSel(r.addr)
                      box.current?.focus({ preventScroll: true })
                    }}
                    onDoubleClick={openAsm}
                    className={cn('cursor-default', r.addr === sel && 'bg-accent', isIp && 'bg-primary/15')}
                  >
                    <td className="w-6 pl-2">
                      <button
                        aria-label="Toggle breakpoint"
                        onClick={(e) => {
                          e.stopPropagation()
                          toggleBp(r.addr)
                        }}
                        className={cn('block size-3 rounded-full border', bps.has(r.addr) ? 'border-red-500 bg-red-500' : 'border-transparent hover:border-muted-foreground')}
                      />
                    </td>
                    <td className={cn('px-2 py-0.5 whitespace-nowrap', bps.has(r.addr) ? 'text-red-400' : quiet)}>
                      {isIp ? '►' : ' '} {h(r.addr, 8)}
                    </td>
                    <td className={cn('hidden px-2 whitespace-nowrap sm:table-cell', quiet)}>
                      {r.bytes.map((b, i) => (
                        <span key={i} className={cn(b !== program.bytes[off + i] && 'font-semibold text-red-400')}>
                          {h(b, 2)}{' '}
                        </span>
                      ))}
                    </td>
                    <td
                      className={cn(
                        'px-2 whitespace-nowrap',
                        r.kind === 'jcc' && 'text-yellow-400',
                        r.kind === 'jump' && 'text-yellow-400',
                        r.kind === 'call' && 'text-sky-400',
                        r.kind === 'ret' && 'text-sky-400',
                        r.kind === 'bad' && 'text-destructive',
                      )}
                    >
                      {r.text}
                    </td>
                    <td className={cn('hidden w-full px-2 lg:table-cell', quiet)}>
                      {prog.comments?.[r.addr] && r.bytes.every((b, i) => b === program.bytes[off + i]) ? `; ${prog.comments[r.addr]}` : ''}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <div className="space-y-0.5 p-2">
          {REGS.map((r) => (
            <div key={r} className="flex justify-between">
              <span className="text-muted-foreground">{r.toUpperCase()}</span>
              <span className={cn(prev && prev.regs[r] !== sim.regs[r] && 'font-semibold text-red-400')}>{h(sim.regs[r], 8)}</span>
            </div>
          ))}
          <div className="flex justify-between border-b pb-1.5">
            <span className="text-muted-foreground">EIP</span>
            <span>{h(sim.ip, 8)}</span>
          </div>
          <div className="pt-1 font-sans text-[11px] text-muted-foreground">Flags (click to flip)</div>
          {(['zf', 'sf'] as const).map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={sim[f]}
              onClick={() => flip(f)}
              className="flex w-full cursor-pointer justify-between rounded select-none hover:bg-accent"
              title="Click to flip"
            >
              <span className="text-muted-foreground">{f.toUpperCase()}</span>
              <span className={cn(prev && prev[f] !== sim[f] && 'font-semibold text-red-400')}>{sim[f] ? 1 : 0}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="min-h-8 border-t bg-muted/30 px-3 py-1.5 font-sans text-sm">
        {preview && <span className={cn('font-mono font-semibold', preview.includes('not') ? 'text-muted-foreground' : 'text-emerald-500')}>{preview}.</span>}
        {preview && ' '}
        <span className={cn(sim.status === 'crashed' && 'text-destructive')}>{sim.note ?? 'Press F8 to run one instruction.'}</span>
      </div>

      <Tabs defaultValue="out" className="gap-0 border-t font-sans">
        <TabsList className="m-1.5">
          <TabsTrigger value="out">Program output</TabsTrigger>
          {pseudo && <TabsTrigger value="c">Decompiler</TabsTrigger>}
        </TabsList>
        <TabsContent value="out" className="px-3 pb-3">
          {lastBox ? (
            <div className="inline-block overflow-hidden rounded-md border bg-background shadow">
              <div className="bg-muted px-3 py-1 text-xs text-muted-foreground">Message</div>
              <div className="px-4 py-3 text-sm">{lastBox}</div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Nothing shown yet. Message boxes of the program appear here.</p>
          )}
          {sim.output.length > 1 && <p className="mt-2 text-xs text-muted-foreground">Earlier: {sim.output.slice(0, -1).join(' · ')}</p>}
        </TabsContent>
        {pseudo && (
          <TabsContent value="c" className="px-3 pb-3">
            <pre className="overflow-x-auto rounded-md bg-muted/50 p-3 font-mono text-[13px] leading-relaxed">{pseudo}</pre>
            <p className="mt-2 text-xs text-muted-foreground">
              This is what a decompiler (Ghidra, IDA) makes of the same bytes. It shows the original code, not your patches.
            </p>
          </TabsContent>
        )}
      </Tabs>

      <Dialog open={asmOpen} onOpenChange={setAsmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Assemble at {h(sel, 8)}</DialogTitle>
            <DialogDescription>
              Type the new instruction. If it is shorter than the old one, "Fill with NOPs" cleans up the bytes that are left over. If it is
              longer, it eats into the next instruction.
            </DialogDescription>
          </DialogHeader>
          <Input
            autoFocus
            aria-label="Instruction"
            value={asmText}
            onChange={(e) => setAsmText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && doAsm()}
            className="font-mono"
            spellCheck={false}
          />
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
