// Runs a function of a real 64-bit Windows program in the page: a PE loader, an x64 interpreter for the
// instructions our targets use, and stand-ins for the Windows functions they call.
// It is a rehearsal room, not a replacement for a debugger: the real work is done in x64dbg on the student's PC.
import { ConditionCode, Decoder, DecoderOptions, FlowControl, Formatter, FormatterSyntax, Instruction, MemorySizeExt, Mnemonic, OpKind, Register, initIced } from '@/vendor/iced_x86'

export { initIced }

export type Op =
  | { k: 'r'; i: number; size: number; high: boolean }
  | { k: 'm'; base: number; index: number; scale: number; disp: bigint; size: number }
  | { k: 'i'; v: bigint }
  | { k: 'x'; i: number }
  | { k: '?' }

export interface Ins {
  addr: number
  len: number
  bytes: number[]
  text: string
  mn: string
  cc: string
  ops: Op[]
  target: number | null
  flow: 'next' | 'jmp' | 'jcc' | 'call' | 'ret' | 'other'
  bad: boolean
  comment: string
}

export interface Box {
  title: string
  text: string
}

export interface EmuConfig {
  /** where to start: the function the mission is about */
  start: number
  /** files that exist "next to the program" */
  files?: Record<string, Uint8Array>
  /** what the student typed into the program's window, by control id, for GetDlgItemTextA */
  fields?: Record<number, string>
  /** buttons the student presses once the window is up, by control id, each after typing `type` into its boxes */
  clicks?: { id: number; type?: Record<number, string> }[]
}

interface Win {
  cls: string
  text: string
  id: number
  parent: number
  items: string[]
  gone?: boolean
}
interface Msg {
  hwnd: number
  msg: number
  wp?: number
  click?: NonNullable<EmuConfig['clicks']>[number]
}
const MSG_NAMES: Record<number, string> = { 0x2: 'WM_DESTROY', 0xf: 'WM_PAINT', 0x111: 'WM_COMMAND', 0x113: 'WM_TIMER' }

export const R64 = ['rax', 'rcx', 'rdx', 'rbx', 'rsp', 'rbp', 'rsi', 'rdi', 'r8', 'r9', 'r10', 'r11', 'r12', 'r13', 'r14', 'r15']
const LEGACY = ['ax', 'cx', 'dx', 'bx', 'sp', 'bp', 'si', 'di']
const M64 = 0xffffffffffffffffn
const M128 = (1n << 128n) - 1n
const API_BASE = 0x7ffb00000000
const RET_MAGIC = 0x7ffe00001000
const VEH_RET = 0x7ffe00002000
// the clock every run sees: 15 December 2026, as a FILETIME (100 ns steps since 1601)
export const NOW = 134417664000000000n
const STACK_BASE = 0x100000
const STACK_SIZE = 0x50000

export function parseReg(name: string): { i: number; size: number; high: boolean } | null {
  const n = name.toLowerCase()
  let i = R64.indexOf(n)
  if (i >= 0) return { i, size: 8, high: false }
  let m
  if (n[0] === 'e' && (i = LEGACY.indexOf(n.slice(1))) >= 0) return { i, size: 4, high: false }
  if ((i = LEGACY.indexOf(n)) >= 0) return { i, size: 2, high: false }
  if ((m = /^r(\d+)([dwlb])$/.exec(n)) && +m[1] >= 8 && +m[1] <= 15) return { i: +m[1], size: m[2] === 'd' ? 4 : m[2] === 'w' ? 2 : 1, high: false }
  if ((i = ['al', 'cl', 'dl', 'bl', 'spl', 'bpl', 'sil', 'dil'].indexOf(n)) >= 0) return { i, size: 1, high: false }
  if ((i = ['ah', 'ch', 'dh', 'bh'].indexOf(n)) >= 0) return { i, size: 1, high: true }
  return null
}

const mask = (size: number) => (1n << BigInt(size * 8)) - 1n
const signBit = (v: bigint, size: number) => ((v >> BigInt(size * 8 - 1)) & 1n) === 1n
const signed = (v: bigint, size: number) => (signBit(v, size) ? v - (1n << BigInt(size * 8)) : v)
export const hex = (v: bigint | number, w = 0) => v.toString(16).toUpperCase().padStart(w, '0')

/** an .ini file the way GetPrivateProfileString reads it: [section] then key=value, names in any case */
export function iniGet(text: string, section: string, key: string): string | undefined {
  let inside = false
  for (const line of text.split(/\r?\n/)) {
    const s = /^\s*\[(.*)\]\s*$/.exec(line)
    if (s) inside = s[1].trim().toLowerCase() === section.toLowerCase()
    else if (inside) {
      const at = line.indexOf('=')
      if (at > 0 && line.slice(0, at).trim().toLowerCase() === key.toLowerCase()) return line.slice(at + 1).trim()
    }
  }
}

export function iniSet(text: string, section: string, key: string, value: string): string {
  const lines = text ? text.split(/\r?\n/).filter((l, k, all) => l || k < all.length - 1) : []
  let start = lines.findIndex((l) => l.trim().toLowerCase() === `[${section.toLowerCase()}]`)
  if (start < 0) {
    lines.push(`[${section}]`)
    start = lines.length - 1
  }
  let end = lines.findIndex((l, k) => k > start && /^\s*\[/.test(l))
  if (end < 0) end = lines.length
  const at = lines.findIndex((l, k) => k > start && k < end && l.split('=')[0].trim().toLowerCase() === key.toLowerCase())
  if (at >= 0) lines[at] = `${key}=${value}`
  else lines.splice(end, 0, `${key}=${value}`)
  return lines.join('\r\n') + '\r\n'
}

class Fault extends Error {}
/** an exception the program may catch itself; without a handler it is a crash like any other */
class Raised extends Fault {
  readonly code: number
  readonly text: string
  readonly addr: number
  constructor(code: number, text: string, addr: number) {
    super(`${text} at ${hex(BigInt(addr))}, and the program installed no handler for it. The program crashes here.`)
    this.code = code
    this.text = text
    this.addr = addr
  }
}

interface Region {
  base: number
  data: Uint8Array
}

export class Emu {
  regs = new BigUint64Array(16)
  xmm: bigint[] = Array.from({ length: 16 }, () => 0n)
  rip = 0
  zf = false
  cf = false
  sf = false
  of = false
  pf = false
  status: 'paused' | 'exited' | 'crashed' = 'paused'
  exitCode = 0
  boxes: Box[] = []
  calls: string[] = []
  note = ''
  steps = 0
  /** registers changed by the last step */
  changed = new Set<number>()
  imageBase = 0
  image: Uint8Array
  private original: Uint8Array
  private file: Uint8Array
  private regions: Region[] = []
  private imports = new Map<number, string>() // fake address -> name
  private iat = new Map<number, string>() // IAT slot -> name
  private cache = new Map<number, Ins>()
  private handles = new Map<number, { name: string; data: Uint8Array; pos: number }>()
  private lastError = 0
  private fmt: Formatter
  private textFrom = 0
  private textTo = 0
  /** the files next to the program; what it writes lands here */
  readonly files: Record<string, Uint8Array>
  readonly fields: Record<number, string>
  readonly start: number
  /** the program's windows, by handle; the first one is the main window */
  windows = new Map<number, Win>()
  /** what the program painted with TextOutA */
  drawn: string[] = []
  private wndproc = 0
  private classes = new Map<string, number>()
  private posted: Msg[] = []
  private quit = false
  private veh = 0
  private raised: { ctx: number; flags: boolean[] } | null = null
  private queue: Msg[] | null = null
  private readonly clicks: NonNullable<EmuConfig['clicks']>

  constructor(file: Uint8Array, cfg: EmuConfig, patches?: Map<number, number>) {
    this.file = file
    this.start = cfg.start
    this.files = { ...cfg.files }
    this.fields = { ...cfg.fields }
    this.clicks = cfg.clicks ?? []
    const dv = new DataView(file.buffer, file.byteOffset, file.byteLength)
    const pe = dv.getUint32(0x3c, true)
    if (dv.getUint16(0, true) !== 0x5a4d || dv.getUint32(pe, true) !== 0x4550 || dv.getUint16(pe + 24, true) !== 0x20b) throw new Error('Not a 64-bit Windows program')
    const opt = pe + 24
    this.imageBase = Number(dv.getBigUint64(opt + 24, true))
    this.image = new Uint8Array(dv.getUint32(opt + 56, true))
    this.image.set(file.subarray(0, dv.getUint32(opt + 60, true)))
    const nsec = dv.getUint16(pe + 6, true)
    let s = opt + dv.getUint16(pe + 20, true)
    for (let i = 0; i < nsec; i++, s += 40) {
      const vaddr = dv.getUint32(s + 12, true)
      const rsize = dv.getUint32(s + 16, true)
      const raw = dv.getUint32(s + 20, true)
      this.image.set(file.subarray(raw, raw + rsize), vaddr)
      if (dv.getUint32(s + 36, true) & 0x20000000 && !this.textTo) {
        this.textFrom = this.imageBase + vaddr
        this.textTo = this.textFrom + Math.max(dv.getUint32(s + 8, true), rsize)
      }
    }
    this.regions = [
      { base: this.imageBase, data: this.image },
      { base: STACK_BASE, data: new Uint8Array(STACK_SIZE) },
    ]
    const idv = new DataView(this.image.buffer)
    // imports: every IAT slot gets a made-up address that we recognise when the program calls it
    const impRva = dv.getUint32(opt + 112 + 8, true)
    let n = 0
    for (let d = impRva; impRva && idv.getUint32(d + 12, true); d += 20) {
      const names = idv.getUint32(d, true) || idv.getUint32(d + 16, true)
      const slots = idv.getUint32(d + 16, true)
      for (let k = 0; ; k++) {
        const v = idv.getBigUint64(names + k * 8, true)
        if (!v) break
        const name = v >> 63n ? `#${v & 0xffffn}` : this.cstr(this.imageBase + Number(v) + 2, 80)
        const fake = API_BASE + n++ * 0x10
        idv.setBigUint64(slots + k * 8, BigInt(fake), true)
        this.imports.set(fake, name)
        this.iat.set(this.imageBase + slots + k * 8, name)
      }
    }
    this.original = this.image.slice()
    patches?.forEach((b, va) => {
      this.image[va - this.imageBase] = b
      if (!this.isCode(va)) this.edits.set(va, b)
    })
    this.fmt = new Formatter(FormatterSyntax.Intel)
    this.fmt.hexPrefix = '0x'
    this.fmt.hexSuffix = ''
    this.fmt.spaceAfterOperandSeparator = true
    this.fmt.showBranchSize = false
    this.fmt.branchLeadingZeros = false
    this.fmt.ripRelativeAddresses = false
    // as if Windows had just called the function: a return address on the stack, WinMain's four arguments in place
    this.regs[4] = BigInt(STACK_BASE + STACK_SIZE - 0x1000)
    this.push(BigInt(RET_MAGIC))
    this.regs[1] = BigInt(this.imageBase)
    this.regs[9] = 10n
    this.rip = cfg.start
    this.note = 'Paused at the start of the function. Press F8 to run one instruction.'
  }

  free() {
    this.fmt.free()
  }

  // ---------- memory ----------
  private region(addr: number, size: number): Region {
    for (const r of this.regions) if (size >= 0 && addr >= r.base && addr + size <= r.base + r.data.length) return r
    throw new Fault(`Access violation: the program touched memory at ${hex(addr)}, and there is nothing there.`)
  }
  read(addr: number, size: number): bigint {
    const r = this.region(addr, size)
    let v = 0n
    for (let i = size - 1; i >= 0; i--) v = (v << 8n) | BigInt(r.data[addr - r.base + i])
    return v
  }
  write(addr: number, size: number, v: bigint) {
    const r = this.region(addr, size)
    for (let i = 0; i < size; i++) r.data[addr - r.base + i] = Number((v >> BigInt(i * 8)) & 0xffn)
    if (r.data === this.image && addr < this.textTo && addr + size > this.textFrom) this.cache.clear()
  }
  bytes(addr: number, n: number): Uint8Array {
    const r = this.region(addr, n)
    return r.data.subarray(addr - r.base, addr - r.base + n)
  }
  private fileText(path: string): string {
    const base = path.split(/[\\/]/).pop()!.toLowerCase()
    const key = Object.keys(this.files).find((k) => k.toLowerCase() === base)
    return key ? Array.from(this.files[key], (c) => String.fromCharCode(c)).join('') : ''
  }
  /** a message the program caused itself (a timer, a closed window): it comes before the student's next click */
  private post(m: Msg) {
    if (!this.queue) return void this.posted.push(m)
    const at = this.queue.findIndex((q) => q.click)
    this.queue.splice(at < 0 ? this.queue.length : at, 0, m)
  }
  /** text plus its zero into a buffer of `size` bytes, as the Get...TextA functions do */
  private writeStr(addr: number, text: string, size: number) {
    for (let k = 0; k < text.length; k++) this.write(addr + k, 1, BigInt(text.charCodeAt(k) & 0xff))
    if (size > 0) this.write(addr + text.length, 1, 0n)
  }
  /** zero-terminated text at addr, or '' if that is not readable text */
  cstr(addr: number, max = 260): string {
    let s = ''
    try {
      for (let i = 0; i < max; i++) {
        const c = Number(this.read(addr + i, 1))
        if (!c) return s
        s += String.fromCharCode(c)
      }
    } catch {
      return ''
    }
    return s
  }
  /** a short printable text at addr (3 characters or more), for hints next to registers and code */
  textAt(addr: number): string {
    if (addr < 0x10000) return ''
    const s = this.cstr(addr, 64)
    return s.length >= 3 && /^[\x20-\x7e]+$/.test(s) ? s : ''
  }
  private push(v: bigint) {
    this.regs[4] -= 8n
    this.write(Number(this.regs[4]), 8, v)
  }
  private pop(): bigint {
    const v = this.read(Number(this.regs[4]), 8)
    this.regs[4] += 8n
    return v
  }

  // ---------- patches ----------
  // the program rewrites its own data as it runs, so a data byte counts as patched only when the student wrote it
  private edits = new Map<number, number>()
  private isCode(va: number) {
    return va >= this.textFrom && va < this.textTo
  }
  isPatched(va: number) {
    if (!this.isCode(va)) return this.edits.has(va) && this.edits.get(va) !== this.original[va - this.imageBase]
    return this.image[va - this.imageBase] !== this.original[va - this.imageBase]
  }
  patches(): Map<number, number> {
    const m = new Map<number, number>()
    for (let va = this.textFrom; va < this.textTo; va++) if (this.isPatched(va)) m.set(va, this.image[va - this.imageBase])
    this.edits.forEach((b, va) => this.isPatched(va) && m.set(va, b))
    return m
  }
  /** write bytes anywhere in the image, like x64dbg's binary edit in the dump */
  poke(va: number, bytes: number[]) {
    const at = va - this.imageBase
    if (at < 0 || at + bytes.length > this.image.length) throw new Fault(`${hex(va)} is outside the program's image.`)
    bytes.forEach((b, k) => {
      this.image[at + k] = b
      if (!this.isCode(va + k)) this.edits.set(va + k, b)
    })
    this.cache.clear()
  }
  /** write bytes into the code; with fill, the rest of the last instruction hit becomes NOPs (like x64dbg) */
  patch(va: number, bytes: number[], fill = true) {
    let end = va + bytes.length
    if (fill) for (end = va; end < va + bytes.length; ) end += this.decode(end).len
    for (let a = va; a < end; a++) this.image[a - this.imageBase] = a - va < bytes.length ? bytes[a - va] : 0x90
    this.cache.clear()
  }
  /** the program file with the current patches applied */
  patchedFile(): Uint8Array {
    const out = this.file.slice()
    const dv = new DataView(out.buffer)
    const pe = dv.getUint32(0x3c, true)
    const opt = pe + 24
    this.patches().forEach((b, va) => {
      const rva = va - this.imageBase
      let s = opt + dv.getUint16(pe + 20, true)
      for (let i = 0; i < dv.getUint16(pe + 6, true); i++, s += 40) {
        const vaddr = dv.getUint32(s + 12, true)
        if (rva >= vaddr && rva < vaddr + dv.getUint32(s + 16, true)) out[dv.getUint32(s + 20, true) + rva - vaddr] = b
      }
    })
    return out
  }

  // ---------- decoding ----------
  decode(addr: number): Ins {
    const hit = this.cache.get(addr)
    if (hit) return hit
    let raw: Uint8Array | null = null
    for (let n = 15; n > 0 && !raw; n--) {
      try {
        raw = this.bytes(addr, n)
      } catch {
        /* fewer bytes left in this region, or no memory here at all */
      }
    }
    if (!raw) return { addr, len: 1, bytes: [], text: '???', mn: '', cc: '', ops: [], target: null, flow: 'other', bad: true, comment: '' }
    const d = new Decoder(64, raw.slice(), DecoderOptions.None)
    d.ip = BigInt(addr)
    const ins = new Instruction()
    d.decodeOut(ins)
    const ops: Op[] = []
    for (let i = 0; i < ins.opCount; i++) {
      const kind = ins.opKind(i)
      if (kind === OpKind.Register) {
        const name = Register[ins.opRegister(i)] ?? ''
        const r = parseReg(name)
        const x = /^XMM(\d+)$/.exec(name)
        ops.push(r ? { k: 'r', ...r } : x ? { k: 'x', i: +x[1] } : { k: '?' })
      } else if (kind === OpKind.Memory) {
        const base = ins.memoryBase
        const rip = base === Register.RIP
        const b = rip || base === Register.None ? null : parseReg(Register[base])
        const x = ins.memoryIndex === Register.None ? null : parseReg(Register[ins.memoryIndex])
        if ((b && b.size !== 8) || (x && x.size !== 8)) ops.push({ k: '?' })
        else ops.push({ k: 'm', base: b ? b.i : -1, index: x ? x.i : -1, scale: ins.memoryIndexScale, disp: ins.memoryDisplacement & M64, size: MemorySizeExt.size(ins.memorySize) })
      } else if (kind >= OpKind.Immediate8 && kind <= OpKind.Immediate32to64) ops.push({ k: 'i', v: ins.immediate(i) & M64 })
      else if (kind === OpKind.NearBranch64) ops.push({ k: 'i', v: ins.nearBranchTarget })
      else ops.push({ k: '?' })
    }
    const fc = ins.flowControl
    const flow: Ins['flow'] =
      fc === FlowControl.Next ? 'next' : fc === FlowControl.UnconditionalBranch || fc === FlowControl.IndirectBranch ? 'jmp' : fc === FlowControl.ConditionalBranch ? 'jcc' : fc === FlowControl.Call || fc === FlowControl.IndirectCall ? 'call' : fc === FlowControl.Return ? 'ret' : 'other'
    const bad = ins.isInvalid
    let text = bad ? `db ${hex(raw[0], 2)}  ; ???` : this.fmt.format(ins)
    let comment = ''
    const target = fc === FlowControl.UnconditionalBranch || fc === FlowControl.ConditionalBranch || fc === FlowControl.Call ? Number(ins.nearBranchTarget) : null
    for (const o of ops)
      if (o.k === 'm' && o.base < 0 && o.index < 0) {
        const a = Number(o.disp)
        const api = this.iat.get(a)
        if (api) text = text.replace(/\[0x[0-9A-F]+\]/, `[<${api}>]`)
        else if (ins.mnemonic === Mnemonic.Lea && this.textAt(a)) comment = `"${this.textAt(a)}"`
      }
    const out: Ins = {
      addr,
      len: bad ? 1 : ins.length,
      bytes: Array.from(raw.subarray(0, bad ? 1 : ins.length)),
      text,
      mn: bad ? '' : Mnemonic[ins.mnemonic].toLowerCase(),
      cc: ins.conditionCode === ConditionCode.None ? '' : ConditionCode[ins.conditionCode],
      ops,
      target,
      flow,
      bad,
      comment,
    }
    ins.free()
    d.free()
    this.cache.set(addr, out)
    return out
  }
  /** the instructions from one address up to another, read one after the other */
  listing(from: number, to: number): Ins[] {
    const out: Ins[] = []
    for (let a = from; a < to; ) {
      const i = this.decode(a)
      out.push(i)
      a += i.len
    }
    return out
  }

  // ---------- operands ----------
  private ea(o: Op & { k: 'm' }): number {
    return Number(this.ea64(o))
  }
  /** mul/imul with one operand: rdx:rax = rax × it. Compilers divide by a constant this way */
  private mul1(o: Op, size: number, signedMul: boolean) {
    if (size < 4) throw new Fault('The browser CPU does not know the 8- and 16-bit one-operand multiply yet.')
    const m = mask(size)
    const conv = (v: bigint) => (signedMul ? signed(v, size) : v)
    const full = conv(this.regs[0] & m) * conv(this.get(o, size))
    const lo = full & m
    this.set({ k: 'r', i: 0, size, high: false }, lo)
    this.set({ k: 'r', i: 2, size, high: false }, (full >> BigInt(size * 8)) & m)
    this.cf = this.of = signedMul ? signed(lo, size) !== full : full >> BigInt(size * 8) !== 0n
  }
  /** the full 64-bit sum: lea keeps all of it, where a Number would round away the low bits of a "negative" address */
  private ea64(o: Op & { k: 'm' }): bigint {
    let a = o.disp
    if (o.base >= 0) a += this.regs[o.base]
    if (o.index >= 0) a += this.regs[o.index] * BigInt(o.scale)
    return a & M64
  }
  private get(o: Op, size: number): bigint {
    if (o.k === 'r') return o.high ? (this.regs[o.i] >> 8n) & 0xffn : this.regs[o.i] & mask(o.size)
    if (o.k === 'm') return this.read(this.ea(o), o.size || size)
    if (o.k === 'i') return o.v & mask(size)
    throw new Fault('operand')
  }
  private set(o: Op, v: bigint) {
    if (o.k === 'r') {
      const old = this.regs[o.i]
      if (o.high) this.regs[o.i] = (old & ~0xff00n) | ((v & 0xffn) << 8n)
      else if (o.size === 8) this.regs[o.i] = v & M64
      else if (o.size === 4) this.regs[o.i] = v & 0xffffffffn // writing a 32-bit register clears the upper half
      else this.regs[o.i] = (old & ~mask(o.size)) | (v & mask(o.size))
      this.changed.add(o.i)
    } else if (o.k === 'm') this.write(this.ea(o), o.size, v)
    else throw new Fault('operand')
  }
  private size(ops: Op[]): number {
    for (const o of ops) if ((o.k === 'r' || o.k === 'm') && o.size) return o.size
    return 8
  }
  private szp(r: bigint, size: number) {
    this.zf = r === 0n
    this.sf = signBit(r, size)
    let b = Number(r & 0xffn)
    b ^= b >> 4
    b ^= b >> 2
    b ^= b >> 1
    this.pf = (b & 1) === 0
  }
  cond(cc: string): boolean {
    switch (cc) {
      case 'o': return this.of
      case 'no': return !this.of
      case 'b': return this.cf
      case 'ae': return !this.cf
      case 'e': return this.zf
      case 'ne': return !this.zf
      case 'be': return this.cf || this.zf
      case 'a': return !this.cf && !this.zf
      case 's': return this.sf
      case 'ns': return !this.sf
      case 'p': return this.pf
      case 'np': return !this.pf
      case 'l': return this.sf !== this.of
      case 'ge': return this.sf === this.of
      case 'le': return this.zf || this.sf !== this.of
      case 'g': return !this.zf && this.sf === this.of
    }
    throw new Fault(`condition ${cc}`)
  }
  private name(o: Op): string {
    return o.k === 'r' ? (o.size === 8 ? R64[o.i] : 'the register') : o.k === 'm' ? 'the value in memory' : 'the number'
  }

  // ---------- running ----------
  step(): void {
    if (this.status !== 'paused') return
    this.changed.clear()
    this.steps++
    try {
      this.exec(this.decode(this.rip))
      if (this.imports.has(this.rip)) this.api(this.imports.get(this.rip)!)
      else if (this.rip === RET_MAGIC) {
        this.status = 'exited'
        this.exitCode = Number(this.regs[0] & 0xffffffffn)
        this.note = 'The function returned to Windows. The program is finished.'
      } else if (this.rip === VEH_RET) this.resume()
    } catch (e) {
      if (e instanceof Raised && this.raise(e)) return
      if (!(e instanceof Fault)) throw e
      this.status = 'crashed'
      this.note = e.message
    }
  }
  /** Windows hands an exception to the handler the program installed: a CONTEXT with every register, and EXCEPTION_POINTERS in rcx */
  private raise(e: Raised): boolean {
    if (!this.veh) return false
    const ctx = (Number(this.regs[4]) - 0x800) & ~0xf
    const rec = ctx - 0x100
    const ptrs = rec - 0x20
    for (let k = ptrs; k < ctx + 0x4d0; k += 8) this.write(k, 8, 0n)
    this.write(rec, 4, BigInt(e.code))
    this.write(rec + 0x10, 8, BigInt(e.addr))
    this.regs.forEach((v, k) => this.write(ctx + 0x78 + k * 8, 8, v))
    this.write(ctx + 0xf8, 8, BigInt(e.addr))
    this.write(ptrs, 8, BigInt(rec))
    this.write(ptrs + 8, 8, BigInt(ctx))
    this.raised = { ctx, flags: [this.zf, this.cf, this.sf, this.of, this.pf] }
    this.regs[4] = BigInt((ptrs - 0x40) & ~0xf)
    this.push(BigInt(VEH_RET))
    this.regs[1] = BigInt(ptrs)
    this.rip = this.veh
    this.calls.push(`${e.text} at ${hex(BigInt(e.addr))} → the program's own handler at ${hex(BigInt(this.veh))}`)
    this.note = `${e.text} at ${hex(BigInt(e.addr))}. Windows hands it to the handler the program installed with AddVectoredExceptionHandler.`
    return true
  }
  /** the handler returned: -1 means "carry on", with the registers it left in the CONTEXT */
  private resume() {
    const r = this.raised!
    this.raised = null
    if ((this.regs[0] & 0xffffffffn) !== 0xffffffffn) {
      this.status = 'crashed'
      this.note = 'The handler did not take the exception (EXCEPTION_CONTINUE_SEARCH). Nobody else does, so the program crashes.'
      return
    }
    this.regs.forEach((_, k) => (this.regs[k] = this.read(r.ctx + 0x78 + k * 8, 8)))
    ;[this.zf, this.cf, this.sf, this.of, this.pf] = r.flags
    this.rip = Number(this.read(r.ctx + 0xf8, 8))
    this.calls.push(`the handler said EXCEPTION_CONTINUE_EXECUTION → on at ${hex(BigInt(this.rip))}`)
    this.note = `The handler fixed things up: the program carries on at ${hex(BigInt(this.rip))}.`
  }
  /** F7: a Windows function lives in a DLL this page never loads, so there is no code to follow: say so instead of looking like F8 */
  stepInto(): void {
    const call = this.decode(this.rip).flow === 'call'
    const n = this.calls.length
    this.step()
    if (call && this.calls.length > n && this.status === 'paused')
      this.note = `${this.calls[n].split('(')[0]} is Windows code, inside a DLL this page does not load, so Into ran it in one step. In x64dbg, F7 here walks into that DLL's code. ${this.note}`
  }
  /** F8: like step, but a call into the program's own code runs until it comes back */
  stepOver(): void {
    const i = this.decode(this.rip)
    const back = this.rip + i.len
    this.step()
    if (i.flow === 'call' && this.rip !== back) for (let n = 0; n < 2_000_000 && this.status === 'paused' && this.rip !== back; n++) this.step()
  }
  run(breakpoints?: Set<number>, max = 2_000_000): void {
    for (let n = 0; n < max && this.status === 'paused'; n++) {
      this.step()
      if (breakpoints?.has(this.rip)) return
    }
    if (this.status === 'paused' && !breakpoints?.has(this.rip)) {
      this.status = 'crashed'
      this.note = 'The program has been running for two million instructions without finishing. An endless loop?'
    }
  }

  private exec(i: Ins) {
    if (i.bad) throw new Fault(`Illegal instruction at ${hex(i.addr)}: these bytes are not a valid instruction. The program crashes here.`)
    if (i.ops.some((o) => o.k === '?')) throw new Fault(`The browser CPU does not know "${i.text}" yet. In x64dbg this instruction runs fine.`)
    const [a, b, c] = i.ops
    if (i.ops.some((o) => o.k === 'x')) {
      this.note = ''
      this.sse(i)
      this.rip = i.addr + i.len
      return
    }
    const size = this.size(i.ops)
    const m = mask(size)
    let next = i.addr + i.len
    this.note = ''
    const arith = (op: 'add' | 'sub', x: bigint, y: bigint, carry = 0n) => {
      const r = (op === 'add' ? x + y + carry : x - y - carry) & m
      this.cf = op === 'add' ? x + y + carry > m : x < y + carry
      this.of = op === 'add' ? signBit(x, size) === signBit(y, size) && signBit(r, size) !== signBit(x, size) : signBit(x, size) !== signBit(y, size) && signBit(r, size) !== signBit(x, size)
      this.szp(r, size)
      return r
    }
    const logic = (r: bigint) => {
      this.cf = this.of = false
      this.szp(r & m, size)
      return r & m
    }
    switch (i.mn) {
      case 'nop':
      case 'endbr64':
        break
      case 'mov':
        this.set(a, this.get(b, size))
        break
      case 'movzx':
        this.set(a, this.get(b, 1))
        break
      case 'movsx':
      case 'movsxd': {
        const bs = b.k === 'r' || b.k === 'm' ? b.size : 4
        this.set(a, signed(this.get(b, bs), bs) & M64)
        break
      }
      case 'lea':
        this.set(a, this.ea64(b as Op & { k: 'm' }))
        break
      case 'push':
        this.push(a.k === 'i' ? signed(a.v & 0xffffffffn, 4) & M64 : this.get(a, 8))
        break
      case 'pop':
        this.set(a, this.pop())
        break
      case 'leave':
        this.regs[4] = this.regs[5]
        this.regs[5] = this.pop()
        break
      case 'add':
        this.set(a, arith('add', this.get(a, size), this.get(b, size)))
        break
      case 'adc':
        this.set(a, arith('add', this.get(a, size), this.get(b, size), this.cf ? 1n : 0n))
        break
      case 'sub':
        this.set(a, arith('sub', this.get(a, size), this.get(b, size)))
        break
      case 'sbb':
        this.set(a, arith('sub', this.get(a, size), this.get(b, size), this.cf ? 1n : 0n))
        break
      case 'cmp': {
        const x = this.get(a, size)
        const y = this.get(b, size)
        arith('sub', x, y)
        this.note = `Compared ${this.name(a)} (${hex(x)}) with ${hex(y)}: ${this.zf ? 'equal, so ZF = 1' : 'not equal, so ZF = 0'}.`
        break
      }
      case 'test': {
        logic(this.get(a, size) & this.get(b, size))
        this.note = `test: the result is ${this.zf ? 'zero, so ZF = 1' : 'not zero, so ZF = 0'}.`
        break
      }
      case 'and':
        this.set(a, logic(this.get(a, size) & this.get(b, size)))
        break
      case 'or':
        this.set(a, logic(this.get(a, size) | this.get(b, size)))
        break
      case 'xor':
        this.set(a, logic(this.get(a, size) ^ this.get(b, size)))
        break
      case 'not':
        this.set(a, ~this.get(a, size) & m)
        break
      case 'neg': {
        const x = this.get(a, size)
        this.set(a, arith('sub', 0n, x))
        this.cf = x !== 0n
        break
      }
      case 'inc':
      case 'dec': {
        const cf = this.cf
        this.set(a, arith(i.mn === 'inc' ? 'add' : 'sub', this.get(a, size), 1n))
        this.cf = cf
        break
      }
      case 'shl':
      case 'sal':
      case 'shr':
      case 'sar': {
        const n = (b ? this.get(b, 1) : 1n) & (size === 8 ? 63n : 31n)
        if (n === 0n) break
        const x = this.get(a, size)
        let r: bigint
        if (i.mn === 'shr') {
          r = x >> n
          this.cf = ((x >> (n - 1n)) & 1n) === 1n
        } else if (i.mn === 'sar') {
          r = (signed(x, size) >> n) & m
          this.cf = ((signed(x, size) >> (n - 1n)) & 1n) === 1n
        } else {
          r = (x << n) & m
          this.cf = ((x >> (BigInt(size * 8) - n)) & 1n) === 1n
        }
        this.of = false
        this.szp(r, size)
        this.set(a, r)
        break
      }
      case 'mul':
        this.mul1(a, size, false)
        break
      case 'imul': {
        if (i.ops.length === 1) {
          this.mul1(a, size, true)
          break
        }
        const x = signed(this.get(i.ops.length === 3 ? b : a, size), size)
        const y = signed(this.get(i.ops.length === 3 ? c : b, size), size)
        const full = x * y
        const r = full & m
        this.cf = this.of = signed(r, size) !== full
        this.szp(r, size)
        this.set(a, r)
        break
      }
      case 'cdqe':
        this.regs[0] = signed(this.regs[0] & 0xffffffffn, 4) & M64
        break
      case 'cdq':
        this.regs[2] = signBit(this.regs[0], 4) ? 0xffffffffn : 0n
        break
      case 'cqo':
        this.regs[2] = signBit(this.regs[0], 8) ? M64 : 0n
        break
      case 'xchg': {
        const x = this.get(a, size)
        this.set(a, this.get(b, size))
        this.set(b, x)
        break
      }
      case 'jmp':
        next = Number(i.target ?? this.get(a, 8))
        this.note = `jmp: always jumps, to ${hex(next)}.`
        break
      case 'call':
        this.push(BigInt(next))
        next = Number(i.target ?? this.get(a, 8))
        break
      case 'ret':
        next = Number(this.pop())
        if (a) this.regs[4] += a.k === 'i' ? a.v : 0n
        break
      case 'int3':
        throw new Fault(`int3 at ${hex(i.addr)}: a breakpoint instruction with no debugger to catch it. The program crashes here.`)
      case 'ud2':
        throw new Raised(0xc000001d, 'EXCEPTION_ILLEGAL_INSTRUCTION', i.addr)
      default:
        if (i.flow === 'jcc') {
          const taken = this.cond(i.cc)
          if (taken) next = i.target!
          this.note = `${i.mn}: the jump is ${taken ? 'TAKEN' : 'NOT taken'}.`
        } else if (i.mn.startsWith('set') && i.cc) this.set(a, this.cond(i.cc) ? 1n : 0n)
        else if (i.mn.startsWith('cmov') && i.cc) {
          if (this.cond(i.cc)) this.set(a, this.get(b, size))
          else if (a.k === 'r' && a.size === 4) this.set(a, this.get(a, 4))
        } else throw new Fault(`The browser CPU does not know "${i.text}" yet. In x64dbg this instruction runs fine.`)
    }
    this.rip = next
  }

  // ---------- SSE: the 128-bit instructions compilers use for loops over bytes ----------
  private vget(o: Op): bigint {
    if (o.k === 'x') return this.xmm[o.i]
    if (o.k === 'm') return this.read(this.ea(o), o.size)
    if (o.k === 'r') return this.regs[o.i] & mask(o.size)
    if (o.k === 'i') return o.v
    throw new Fault('operand')
  }
  private vset(o: Op, v: bigint) {
    if (o.k === 'x') this.xmm[o.i] = v & M128
    else this.set(o, v)
  }
  private sse(i: Ins) {
    const [a, b, c] = i.ops
    const lanes = (v: bigint, bits: number) => Array.from({ length: 128 / bits }, (_, k) => (v >> BigInt(k * bits)) & mask(bits / 8))
    const join = (ls: bigint[], bits: number) => ls.reduce((v, l, k) => v | ((l & mask(bits / 8)) << BigInt(k * bits)), 0n)
    const each = (bits: number, f: (x: bigint, y: bigint) => bigint) => {
      const y = lanes(this.vget(b), bits)
      this.vset(a, join(lanes(this.vget(a), bits).map((x, k) => f(x, y[k])), bits))
    }
    const unpackLow = (bits: number) => {
      const x = lanes(this.vget(a), bits)
      const y = lanes(this.vget(b), bits)
      this.vset(a, join(x.slice(0, 64 / bits).flatMap((l, k) => [l, y[k]]), bits))
    }
    switch (i.mn) {
      case 'movdqa':
      case 'movdqu':
      case 'movaps':
      case 'movups':
        this.vset(a, this.vget(b))
        break
      case 'movq':
        this.vset(a, this.vget(b) & M64)
        break
      case 'movd':
        this.vset(a, this.vget(b) & 0xffffffffn)
        break
      case 'pxor':
      case 'xorps':
      case 'xorpd':
        this.vset(a, this.vget(a) ^ this.vget(b))
        break
      case 'punpcklbw':
        unpackLow(8)
        break
      case 'punpcklwd':
        unpackLow(16)
        break
      case 'pmullw':
        each(16, (x, y) => x * y)
        break
      case 'paddd':
        each(32, (x, y) => x + y)
        break
      case 'paddb':
        each(8, (x, y) => x + y)
        break
      case 'pmaxub':
        each(8, (x, y) => (x > y ? x : y))
        break
      case 'pcmpeqb':
        each(8, (x, y) => (x === y ? 0xffn : 0n))
        break
      case 'pandn':
        this.vset(a, ~this.vget(a) & this.vget(b) & M128)
        break
      case 'punpckhwd': {
        const x = lanes(this.vget(a), 16)
        const y = lanes(this.vget(b), 16)
        this.vset(a, join(x.slice(4).flatMap((l, k) => [l, y[k + 4]]), 16))
        break
      }
      case 'psrad': {
        const n = this.vget(b) > 31n ? 31n : this.vget(b)
        this.vset(a, join(lanes(this.vget(a), 32).map((x) => signed(x, 4) >> n), 32))
        break
      }
      case 'psrld': {
        const n = this.vget(b)
        this.vset(a, join(lanes(this.vget(a), 32).map((x) => (n > 31n ? 0n : x >> n)), 32))
        break
      }
      case 'pshufd': {
        const src = lanes(this.vget(b), 32)
        const imm = Number(this.vget(c))
        this.vset(a, join([0, 1, 2, 3].map((k) => src[(imm >> (2 * k)) & 3]), 32))
        break
      }
      default:
        throw new Fault(`The browser CPU does not know "${i.text}" yet. In x64dbg this instruction runs fine.`)
    }
  }

  // ---------- Windows stand-ins ----------
  /** the wsprintf formats our targets use: %d %i %u %x %X %s %c %%, with flags, width and the l/h size letters */
  sprintf(fmt: string, arg: (k: number) => bigint): string {
    let k = 0
    return fmt.replace(/%([-0#]*)(\d*)([lh]?)([diuxXsc%])/g, (_, flags: string, width: string, _len: string, t: string) => {
      if (t === '%') return '%'
      const v = arg(k++)
      const u32 = v & 0xffffffffn
      const s =
        t === 's'
          ? this.cstr(Number(v & 0xffffffffffffn), 1024)
          : t === 'c'
            ? String.fromCharCode(Number(v & 0xffn))
            : t === 'x' || t === 'X'
              ? (flags.includes('#') && u32 ? '0x' : '') + (t === 'X' ? u32.toString(16).toUpperCase() : u32.toString(16))
              : t === 'u'
                ? u32.toString()
                : signed(u32, 4).toString()
      const w = Number(width || 0)
      return flags.includes('-') ? s.padEnd(w) : s.padStart(w, flags.includes('0') ? '0' : ' ')
    })
  }
  private arg(n: number): bigint {
    return n < 4 ? this.regs[[1, 2, 8, 9][n]] : this.read(Number(this.regs[4]) + 8 + n * 8, 8)
  }
  private api(name: string) {
    const A = (n: number) => this.arg(n)
    const N = (n: number) => Number(this.arg(n) & 0xffffffffffffn)
    let ret = 0n
    let shown = ''
    switch (name) {
      case 'CreateFileA': {
        const want = this.cstr(N(0))
        const base = want.split(/[\\/]/).pop()!
        let key = Object.keys(this.files).find((k) => k.toLowerCase() === base.toLowerCase())
        // CREATE_ALWAYS starts the file empty, and makes it if it is not there
        const how = Number(this.arg(4) & 0xffn)
        if (how === 2 || (how === 4 && !key)) this.files[(key ??= base)] = new Uint8Array(0)
        if (key) {
          ret = BigInt(0x100 + this.handles.size * 4)
          this.handles.set(Number(ret), { name: key, data: this.files[key], pos: 0 })
        } else {
          ret = M64
          this.lastError = 2
        }
        shown = `CreateFileA("${want}") → ${key ? `handle ${hex(ret)}` : 'FFFFFFFFFFFFFFFF (file not found)'}`
        break
      }
      case 'ReadFile': {
        const h = this.handles.get(N(0))
        if (!h) {
          this.lastError = 6
          shown = `ReadFile(handle ${hex(A(0))}) → 0 (that is not an open file)`
          break
        }
        const n = Math.min(N(2), h.data.length - h.pos)
        for (let k = 0; k < n; k++) this.write(N(1) + k, 1, BigInt(h.data[h.pos + k]))
        h.pos += n
        if (A(3)) this.write(N(3), 4, BigInt(n))
        ret = 1n
        shown = `ReadFile(up to ${N(2)} bytes) → read ${n}`
        break
      }
      case 'GetFileSize': {
        const h = this.handles.get(N(0))
        ret = h ? BigInt(h.data.length) : 0xffffffffn
        shown = `GetFileSize → ${hex(ret)}`
        break
      }
      case 'WriteFile': {
        const h = this.handles.get(N(0))
        if (!h) {
          this.lastError = 6
          shown = `WriteFile(handle ${hex(A(0))}) → 0 (that is not an open file)`
          break
        }
        const add = Uint8Array.from({ length: N(2) }, (_, k) => Number(this.read(N(1) + k, 1)))
        const out = new Uint8Array(Math.max(h.data.length, h.pos + add.length))
        out.set(h.data)
        out.set(add, h.pos)
        h.data = this.files[h.name] = out
        h.pos += add.length
        if (A(3)) this.write(N(3), 4, BigInt(add.length))
        ret = 1n
        shown = `WriteFile("${h.name}", ${add.length} bytes: ${[...add].map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join(' ')})`
        break
      }
      case 'GetFileAttributesA': {
        const name = this.cstr(N(0))
        const there = Object.keys(this.files).some((k) => k.toLowerCase() === name.split(/[\\/]/).pop()!.toLowerCase())
        ret = there ? 0x20n : 0xffffffffn
        shown = `GetFileAttributesA("${name}") → ${there ? '20 (the file is there)' : 'FFFFFFFF (no such file)'}`
        break
      }
      case 'EnableWindow':
        ret = 0n
        shown = `EnableWindow(${A(1) ? 'on' : 'off'})`
        break
      case 'AddVectoredExceptionHandler':
        this.veh = N(1)
        ret = 0x7700n
        shown = `AddVectoredExceptionHandler(handler at ${hex(A(1))})`
        break
      case 'GetPrivateProfileStringA': {
        const [sec, key, file] = [this.cstr(N(0)), this.cstr(N(1)), this.cstr(N(5))]
        const found = iniGet(this.fileText(file), sec, key)
        const text = (found ?? this.cstr(N(2))).slice(0, Math.max(N(4) - 1, 0))
        this.writeStr(N(3), text, N(4))
        ret = BigInt(text.length)
        shown = `GetPrivateProfileStringA([${sec}] ${key}) → "${text}"${found === undefined ? ` (not in ${file.split(/[\\/]/).pop()})` : ''}`
        break
      }
      case 'WritePrivateProfileStringA': {
        const [sec, key, value, file] = [this.cstr(N(0)), this.cstr(N(1)), this.cstr(N(2), 1000), this.cstr(N(3))]
        const name = file.split(/[\\/]/).pop()!
        this.files[name] = Uint8Array.from(iniSet(this.fileText(file), sec, key, value), (c) => c.charCodeAt(0) & 0xff)
        ret = 1n
        shown = `WritePrivateProfileStringA([${sec}] ${key} = "${value}") → ${name}`
        break
      }
      case 'GetModuleFileNameA': {
        const path = 'C:\\crackmes\\program.exe'.slice(0, Math.max(N(2) - 1, 0))
        this.writeStr(N(1), path, N(2))
        ret = BigInt(path.length)
        shown = `GetModuleFileNameA → "${path}"`
        break
      }
      case 'CloseHandle':
        ret = 1n
        shown = 'CloseHandle'
        break
      case 'GetLastError':
        ret = BigInt(this.lastError)
        shown = `GetLastError → ${this.lastError}`
        break
      case 'MessageBoxA': {
        const box = { text: this.cstr(N(1), 1000), title: this.cstr(N(2)) }
        this.boxes.push(box)
        ret = 1n
        shown = `MessageBoxA("${box.text}")`
        break
      }
      // the program's window: it paints, the student presses the buttons in `clicks`, then closes it
      case 'RegisterClassA': {
        const proc = Number(this.read(N(0) + 8, 8))
        const cls = this.cstr(Number(this.read(N(0) + 0x40, 8) & 0xffffffffffffn), 60)
        this.classes.set(cls.toLowerCase(), proc)
        this.wndproc ||= proc
        ret = 1n
        shown = `RegisterClassA("${cls}") → window code at ${hex(BigInt(proc))}`
        break
      }
      case 'SetTimer':
        this.post({ hwnd: N(0), msg: 0x113, wp: N(1) })
        ret = A(1)
        shown = `SetTimer(timer ${A(1)}, ${N(2)} ms)`
        break
      case 'DestroyWindow': {
        const w = this.windows.get(N(0))
        if (w) w.gone = true
        this.post({ hwnd: N(0), msg: 0x2 })
        ret = 1n
        shown = `DestroyWindow("${w?.text ?? hex(A(0))}")`
        break
      }
      case 'PostQuitMessage':
        this.quit = true
        shown = 'PostQuitMessage: the message loop ends at the next GetMessageA'
        break
      case 'GetSystemTimeAsFileTime':
        this.write(N(0), 8, NOW)
        shown = 'GetSystemTimeAsFileTime → 15 December 2026'
        break
      case 'lstrcpyA': {
        const s = this.cstr(N(1), 4096)
        this.writeStr(N(0), s, s.length + 1)
        ret = A(0)
        shown = `lstrcpyA("${s.slice(0, 60)}")`
        break
      }
      case 'IsDialogMessageA':
        ret = 0n
        shown = 'IsDialogMessageA → 0'
        break
      case 'DispatchMessageA': {
        const m = N(0)
        const msg = Number(this.read(m + 8, 4))
        const w = this.windows.get(Number(this.read(m, 8)))
        const proc = (w && this.classes.get(w.cls.toLowerCase())) || this.wndproc
        this.calls.push(`DispatchMessageA(${MSG_NAMES[msg] ?? hex(BigInt(msg))}) → the window code at ${hex(BigInt(proc))}`)
        // a tail call: the window code returns straight to DispatchMessageA's caller
        this.regs[1] = this.read(m, 8)
        this.regs[2] = BigInt(msg)
        this.regs[8] = this.read(m + 16, 8)
        this.regs[9] = this.read(m + 24, 8)
        this.rip = proc
        this.note = `DispatchMessageA hands ${MSG_NAMES[msg] ?? 'the message'} to the window code.`
        return
      }
      case 'GetWindowTextA': {
        const w = this.windows.get(N(0))
        const text = (w ? (this.fields[w.id] ?? w.text) : '').slice(0, Math.max(N(2) - 1, 0))
        this.writeStr(N(1), text, N(2))
        ret = BigInt(text.length)
        shown = `GetWindowTextA → "${text}"`
        break
      }
      case 'SetWindowTextA': {
        const w = this.windows.get(N(0))
        const text = this.cstr(N(1), 1000)
        if (w) {
          w.text = text
          if (w.id in this.fields) this.fields[w.id] = text
        }
        ret = 1n
        shown = `SetWindowTextA("${text}")`
        break
      }
      case 'SendMessageA': {
        const w = this.windows.get(N(0))
        if (N(1) === 0x180 && w) {
          w.items.push(this.cstr(N(3), 200))
          ret = BigInt(w.items.length - 1)
          shown = `SendMessageA(LB_ADDSTRING, "${w.items.at(-1)}")`
        } else shown = `SendMessageA(${hex(A(1))})`
        break
      }
      case 'BeginPaint':
        ret = 0x5000n
        shown = 'BeginPaint → a place to draw'
        break
      case 'TextOutA': {
        const text = this.cstr(N(3), Number(this.arg(4) & 0xffffn))
        this.drawn.push(text)
        ret = 1n
        shown = `TextOutA("${text}")`
        break
      }
      case 'SetTextColor':
      case 'SetBkMode':
      case 'EndPaint':
      case 'LoadCursorA':
      case 'LoadIconA':
      case 'RegisterClassExA':
      case 'ShowWindow':
      case 'UpdateWindow':
      case 'TranslateMessage':
      case 'DefWindowProcA':
      case 'KillTimer':
      case 'SetForegroundWindow':
        ret = 1n
        shown = `${name} → 1`
        break
      case 'CreateWindowExA': {
        ret = BigInt(0x10010 + this.windows.size * 2)
        const text = A(2) ? this.cstr(N(2), 200) : ''
        this.windows.set(Number(ret), { cls: this.cstr(N(1), 60), text, id: Number(this.arg(9) & 0xffffn), parent: Number(this.arg(8) & 0xffffffffffffn), items: [] })
        shown = `CreateWindowExA("${text.slice(0, 60)}") → window ${hex(ret)}`
        break
      }
      case 'GetMessageA': {
        const main = this.windows.keys().next().value ?? 0
        if (!this.queue) this.queue = [{ hwnd: main, msg: 0xf }, ...this.posted.splice(0), ...this.clicks.map((click) => ({ hwnd: main, msg: 0x111, click }))]
        const m = this.quit ? undefined : this.queue.shift()
        if (!m) {
          ret = 0n
          shown = this.quit ? 'GetMessageA → 0 (WM_QUIT: the program closes)' : 'GetMessageA → 0 (you closed the window)'
          break
        }
        const { click } = m
        if (click?.type) Object.assign(this.fields, click.type)
        // a button press goes to the window the button sits in, which may have opened after the main one
        const hwnd = click ? ([...this.windows.values()].reverse().find((w) => w.id === click.id && !w.gone)?.parent || main) : m.hwnd
        this.write(N(0), 8, BigInt(hwnd))
        this.write(N(0) + 8, 4, BigInt(m.msg))
        this.write(N(0) + 16, 8, BigInt(click?.id ?? m.wp ?? 0))
        this.write(N(0) + 24, 8, 0n)
        ret = 1n
        const label = click && [...this.windows.values()].find((w) => w.id === click.id)?.text
        shown = click
          ? `GetMessageA → WM_COMMAND (you pressed "${label ?? click.id}"${click.type ? ` after typing "${Object.values(click.type).join('", "')}"` : ''})`
          : `GetMessageA → ${MSG_NAMES[m.msg]}`
        break
      }
      case 'GetDlgItemTextA': {
        const text = (this.fields[N(1) & 0xffffffff] ?? '').slice(0, Math.max(N(3) - 1, 0))
        this.writeStr(N(2), text, N(3))
        ret = BigInt(text.length)
        shown = `GetDlgItemTextA(control ${N(1) & 0xffffffff}) → "${text}"`
        break
      }
      case 'wsprintfA': {
        const text = this.sprintf(this.cstr(N(1), 1024), (k) => this.arg(2 + k))
        for (let k = 0; k < text.length; k++) this.write(N(0) + k, 1, BigInt(text.charCodeAt(k) & 0xff))
        this.write(N(0) + text.length, 1, 0n)
        ret = BigInt(text.length)
        shown = `wsprintfA("${this.cstr(N(1), 80)}") → "${text}"`
        break
      }
      case 'lstrlenA':
        ret = BigInt(this.cstr(N(0), 4096).length)
        shown = `lstrlenA("${this.cstr(N(0), 40)}") → ${ret}`
        break
      case 'lstrcmpA': {
        const x = this.cstr(N(0), 4096)
        const y = this.cstr(N(1), 4096)
        ret = x === y ? 0n : x < y ? M64 : 1n
        shown = `lstrcmpA("${x}", "${y}") → ${x === y ? '0 (same)' : 'different'}`
        break
      }
      case 'ExitProcess':
        this.status = 'exited'
        this.exitCode = N(0) & 0xffffffff
        this.calls.push(`ExitProcess(${this.exitCode})`)
        this.note = `ExitProcess(${this.exitCode}): the program ends itself.`
        return
      default:
        throw new Fault(`The program calls ${name}, and the browser has no stand-in for that Windows function yet. In x64dbg it runs fine.`)
    }
    this.calls.push(shown)
    this.regs[0] = ret & M64
    this.changed.add(0)
    this.rip = Number(this.pop())
    this.note = `${shown}. The answer is in rax.`
  }
}

// ---------- a small assembler for the Assemble box ----------
const CC: Record<string, number> = { o: 0, no: 1, b: 2, c: 2, nae: 2, ae: 3, nb: 3, nc: 3, e: 4, z: 4, ne: 5, nz: 5, be: 6, na: 6, a: 7, nbe: 7, s: 8, ns: 9, p: 10, np: 11, l: 12, nge: 12, ge: 13, nl: 13, le: 14, ng: 14, g: 15, nle: 15 }
const le32 = (v: number) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]

/** text → bytes for the instructions a patch needs. Numbers are hex, like in x64dbg. Returns an error text when it can't. */
export function assemble64(addr: number, line: string): number[] | string {
  const t = line.trim().toLowerCase().replace(/\s+/g, ' ')
  if (!t) return 'Type an instruction, like: jmp 0x1400010DF'
  const sp = t.indexOf(' ')
  const mn = sp < 0 ? t : t.slice(0, sp)
  const ops = sp < 0 ? [] : t.slice(sp + 1).split(',').map((x) => x.trim())
  const num = (x: string): bigint | null => {
    const neg = x.startsWith('-')
    const d = x.replace(/^-/, '').replace(/^0x/, '').replace(/h$/, '')
    return /^[0-9a-f]+$/.test(d) ? (neg ? -BigInt('0x' + d) : BigInt('0x' + d)) : null
  }
  if (!ops.length) {
    if (mn === 'nop') return [0x90]
    if (mn === 'ret') return [0xc3]
    if (mn === 'int3') return [0xcc]
  }
  const jcc = mn === 'jmp' || mn === 'call' ? -1 : mn[0] === 'j' ? CC[mn.slice(1)] : undefined
  if (jcc !== undefined && ops.length === 1) {
    const target = num(ops[0])
    if (target === null) return `${mn} needs an address, like: ${mn} 0x${hex(addr)}`
    const rel8 = Number(target) - (addr + 2)
    if (mn !== 'call' && rel8 >= -128 && rel8 <= 127) return [mn === 'jmp' ? 0xeb : 0x70 + jcc, rel8 & 255]
    const n = mn === 'jmp' || mn === 'call' ? 5 : 6
    const rel = Number(target) - (addr + n)
    if (rel < -0x80000000 || rel > 0x7fffffff) return 'That address is too far away.'
    return mn === 'jmp' ? [0xe9, ...le32(rel)] : mn === 'call' ? [0xe8, ...le32(rel)] : [0x0f, 0x80 + jcc, ...le32(rel)]
  }
  const r0 = ops[0] ? parseReg(ops[0]) : null
  const r1 = ops[1] ? parseReg(ops[1]) : null
  const wide = (r: { size: number }) => r.size === 8
  const okReg = (r: { size: number; high: boolean } | null): r is { i: number; size: number; high: boolean } => !!r && (r.size === 4 || r.size === 8)
  if ((mn === 'push' || mn === 'pop') && ops.length === 1 && r0 && r0.size === 8) return [...(r0.i >= 8 ? [0x41] : []), (mn === 'push' ? 0x50 : 0x58) + (r0.i & 7)]
  if ((mn === 'inc' || mn === 'dec') && ops.length === 1 && okReg(r0)) {
    const rex = (wide(r0) ? 8 : 0) | (r0.i >= 8 ? 1 : 0)
    return [...(rex ? [0x40 | rex] : []), 0xff, 0xc0 | ((mn === 'inc' ? 0 : 1) << 3) | (r0.i & 7)]
  }
  // mov al, 1: the yes/no a function hands back lives in the lowest byte
  if (mn === 'mov' && ops.length === 2 && r0 && r0.size === 1) {
    const imm = num(ops[1])
    if (imm === null || imm < -128n || imm > 255n) return 'A byte register takes a number from 0 to FF.'
    const rex = r0.i >= 8 ? [0x41] : r0.i >= 4 && !r0.high ? [0x40] : []
    return [...rex, 0xb0 + (r0.high ? r0.i + 4 : r0.i & 7), Number(imm & 0xffn)]
  }
  if (ops.length === 2 && okReg(r0)) {
    const RR: Record<string, number> = { add: 0x01, or: 0x09, and: 0x21, sub: 0x29, xor: 0x31, cmp: 0x39, test: 0x85, mov: 0x89 }
    if (okReg(r1) && RR[mn] !== undefined) {
      if (r1.size !== r0.size) return 'Both registers must have the same size (eax with ecx, rax with rcx).'
      const rex = (wide(r0) ? 8 : 0) | (r1.i >= 8 ? 4 : 0) | (r0.i >= 8 ? 1 : 0)
      return [...(rex ? [0x40 | rex] : []), RR[mn], 0xc0 | ((r1.i & 7) << 3) | (r0.i & 7)]
    }
    const imm = num(ops[1])
    if (imm !== null) {
      const rexB = r0.i >= 8 ? 1 : 0
      if (mn === 'mov') {
        if (!wide(r0)) return imm < -0x80000000n || imm > 0xffffffffn ? 'That number does not fit in 32 bits.' : [...(rexB ? [0x41] : []), 0xb8 + (r0.i & 7), ...le32(Number(imm & 0xffffffffn))]
        if (imm >= -0x80000000n && imm <= 0x7fffffffn) return [0x48 | rexB, 0xc7, 0xc0 | (r0.i & 7), ...le32(Number(imm & 0xffffffffn))]
        const v = imm & M64
        return [0x48 | rexB, 0xb8 + (r0.i & 7), ...le32(Number(v & 0xffffffffn)), ...le32(Number(v >> 32n))]
      }
      const K: Record<string, number> = { add: 0, or: 1, and: 4, sub: 5, xor: 6, cmp: 7 }
      if (K[mn] !== undefined) {
        if (imm < -128n || imm > 127n) return 'Here this assembler only takes small numbers (-80 to 7F).'
        const rex = (wide(r0) ? 8 : 0) | rexB
        return [...(rex ? [0x40 | rex] : []), 0x83, 0xc0 | (K[mn] << 3) | (r0.i & 7), Number(imm & 0xffn)]
      }
    }
  }
  return `I can't assemble "${line.trim()}". This box knows: jmp, je/jne and the other conditional jumps, call, nop, ret, mov, add, sub, and, or, xor, cmp, test, inc, dec, push, pop (registers and numbers).`
}
