// A tiny x86 simulator for the in-browser missions. It decodes REAL machine code, but only a small
// subset of it: enough to teach registers, flags, compares, jumps, calls and patching.
// Anything it doesn't know is an "illegal instruction", which is a lesson of its own.

export const REGS = ['eax', 'ecx', 'edx', 'ebx'] as const
export type Reg = (typeof REGS)[number]

export interface SimProgram {
  base: number // address of the first byte
  bytes: number[]
  /** call targets that stand for Windows API's / program functions: address -> what it does */
  apis: Record<number, { name: string; print?: string; ret?: number }>
  /** comments shown next to addresses */
  comments?: Record<number, string>
}

export interface Decoded {
  addr: number
  size: number
  bytes: number[]
  text: string
  /** for jumps: where it goes */
  target?: number
  kind: 'normal' | 'jump' | 'jcc' | 'call' | 'ret' | 'bad'
}

export interface SimState {
  ip: number
  regs: Record<Reg, number>
  zf: boolean
  sf: boolean
  output: string[]
  calls: string[]
  status: 'ready' | 'running' | 'done' | 'crashed'
  crash?: string
  steps: number
  /** what the last executed instruction did, in plain words */
  note?: string
}

const hex = (n: number, w = 0) => (n >>> 0).toString(16).toUpperCase().padStart(w, '0')
export const h = hex
const s8 = (b: number) => (b & 0x80 ? b - 0x100 : b)
const u32 = (p: number[], i: number) => (p[i] | (p[i + 1] << 8) | (p[i + 2] << 16) | (p[i + 3] << 24)) >>> 0

const JCC: Record<number, [string, string]> = {
  0x74: ['je', 'jump if equal (ZF = 1)'],
  0x75: ['jne', 'jump if not equal (ZF = 0)'],
  0x7c: ['jl', 'jump if less (SF = 1)'],
  0x7d: ['jge', 'jump if greater or equal (SF = 0)'],
}

export function decode(p: SimProgram, addr: number): Decoded {
  const i = addr - p.base
  const b = p.bytes
  const take = (n: number) => b.slice(i, i + n)
  const bad = (): Decoded => ({ addr, size: 1, bytes: take(1), text: `db ${hex(b[i] ?? 0, 2)}  ; ???`, kind: 'bad' })
  if (i < 0 || i >= b.length) return { addr, size: 1, bytes: [], text: '???', kind: 'bad' }
  const op = b[i]
  const need = (n: number) => i + n <= b.length
  if (op === 0x90) return { addr, size: 1, bytes: take(1), text: 'nop', kind: 'normal' }
  if (op === 0xc3) return { addr, size: 1, bytes: take(1), text: 'ret', kind: 'ret' }
  if (op >= 0xb8 && op <= 0xbb && need(5))
    return { addr, size: 5, bytes: take(5), text: `mov ${REGS[op - 0xb8]}, ${hex(u32(b, i + 1))}h`, kind: 'normal' }
  if (op === 0x3d && need(5)) return { addr, size: 5, bytes: take(5), text: `cmp eax, ${hex(u32(b, i + 1))}h`, kind: 'normal' }
  if (op === 0x83 && need(3)) {
    const m = b[i + 1]
    const r = m & 7
    if (m >= 0xc0 && r < 4) {
      const kind = (m >> 3) & 7
      const name = kind === 7 ? 'cmp' : kind === 0 ? 'add' : kind === 5 ? 'sub' : null
      if (name) return { addr, size: 3, bytes: take(3), text: `${name} ${REGS[r]}, ${hex(b[i + 2])}h`, kind: 'normal' }
    }
    return bad()
  }
  if ((op === 0x39 || op === 0x01 || op === 0x29 || op === 0x31 || op === 0x89 || op === 0x85) && need(2)) {
    const m = b[i + 1]
    const dst = m & 7
    const src = (m >> 3) & 7
    if (m >= 0xc0 && dst < 4 && src < 4) {
      const name = { 0x39: 'cmp', 0x01: 'add', 0x29: 'sub', 0x31: 'xor', 0x89: 'mov', 0x85: 'test' }[op]!
      return { addr, size: 2, bytes: take(2), text: `${name} ${REGS[dst]}, ${REGS[src]}`, kind: 'normal' }
    }
    return bad()
  }
  if (op === 0xff && need(2)) {
    const m = b[i + 1]
    if (m >= 0xc0 && m <= 0xc3) return { addr, size: 2, bytes: take(2), text: `inc ${REGS[m - 0xc0]}`, kind: 'normal' }
    if (m >= 0xc8 && m <= 0xcb) return { addr, size: 2, bytes: take(2), text: `dec ${REGS[m - 0xc8]}`, kind: 'normal' }
    return bad()
  }
  if (op === 0xeb && need(2)) {
    const target = addr + 2 + s8(b[i + 1])
    return { addr, size: 2, bytes: take(2), text: `jmp ${hex(target)}`, target, kind: 'jump' }
  }
  if (JCC[op] && need(2)) {
    const target = addr + 2 + s8(b[i + 1])
    return { addr, size: 2, bytes: take(2), text: `${JCC[op][0]} ${hex(target)}`, target, kind: 'jcc' }
  }
  if (op === 0xe8 && need(5)) {
    const target = (addr + 5 + (u32(b, i + 1) | 0)) >>> 0
    const api = p.apis[target]
    return { addr, size: 5, bytes: take(5), text: `call ${api ? api.name : hex(target)}`, target, kind: 'call' }
  }
  return bad()
}

/** linear sweep, the way a simple disassembler reads code */
export function disassemble(p: SimProgram): Decoded[] {
  const out: Decoded[] = []
  let a = p.base
  while (a < p.base + p.bytes.length) {
    const d = decode(p, a)
    out.push(d)
    a += d.size
  }
  return out
}

export function reset(p: SimProgram): SimState {
  return { ip: p.base, regs: { eax: 0, ecx: 0, edx: 0, ebx: 0 }, zf: false, sf: false, output: [], calls: [], status: 'ready', steps: 0 }
}

export function step(p: SimProgram, prev: SimState): SimState {
  if (prev.status === 'done' || prev.status === 'crashed') return prev
  const s: SimState = { ...prev, regs: { ...prev.regs }, output: [...prev.output], calls: [...prev.calls], status: 'running', steps: prev.steps + 1 }
  const d = decode(p, s.ip)
  const crash = (why: string): SimState => ({ ...s, status: 'crashed', crash: why, note: why })
  if (s.steps > 500) return crash('The program runs in circles (500 steps). An endless loop?')
  if (d.kind === 'bad') return crash(`Illegal instruction at ${hex(s.ip)}: the CPU can't make sense of byte ${hex(p.bytes[s.ip - p.base] ?? 0, 2)}. Crash!`)
  const b = d.bytes
  const setFlags = (v: number) => {
    s.zf = (v >>> 0) === 0
    s.sf = (v & 0x80000000) !== 0
  }
  let next = s.ip + d.size
  const op = b[0]
  if (op === 0x90) s.note = 'nop: does nothing. On purpose.'
  else if (op === 0xc3) {
    return { ...s, status: 'done', note: 'ret: the function is finished.' }
  } else if (op >= 0xb8 && op <= 0xbb) {
    const r = REGS[op - 0xb8]
    s.regs[r] = u32(b, 1)
    s.note = `${r} now holds ${hex(s.regs[r])}h.`
  } else if (op === 0x3d) {
    setFlags((s.regs.eax - u32(b, 1)) | 0)
    s.note = `Compared eax (${hex(s.regs.eax)}h) with ${hex(u32(b, 1))}h: ${s.zf ? 'equal, so ZF = 1' : 'not equal, so ZF = 0'}.`
  } else if (op === 0x83) {
    const r = REGS[b[1] & 7]
    const kind = (b[1] >> 3) & 7
    const imm = s8(b[2])
    if (kind === 7) {
      setFlags((s.regs[r] - imm) | 0)
      s.note = `Compared ${r} (${hex(s.regs[r])}h) with ${hex(b[2])}h: ${s.zf ? 'equal, so ZF = 1' : 'not equal, so ZF = 0'}.`
    } else {
      s.regs[r] = (kind === 0 ? s.regs[r] + imm : s.regs[r] - imm) >>> 0
      setFlags(s.regs[r])
      s.note = `${r} is now ${hex(s.regs[r])}h.`
    }
  } else if (op === 0xff) {
    const inc = b[1] < 0xc8
    const r = REGS[(b[1] & 7) as 0 | 1 | 2 | 3]
    s.regs[r] = (s.regs[r] + (inc ? 1 : -1)) >>> 0
    setFlags(s.regs[r])
    s.note = `${r} is now ${hex(s.regs[r])}h.`
  } else if (op === 0xeb) {
    next = d.target!
    s.note = `jmp: always jumps, to ${hex(next)}.`
  } else if (JCC[op]) {
    const taken = op === 0x74 ? s.zf : op === 0x75 ? !s.zf : op === 0x7c ? s.sf : !s.sf
    if (taken) next = d.target!
    s.note = `${JCC[op][0]} = ${JCC[op][1]}. ZF = ${s.zf ? 1 : 0}${op >= 0x7c ? `, SF = ${s.sf ? 1 : 0}` : ''}: the jump is ${taken ? 'TAKEN' : 'NOT taken'}.`
  } else if (op === 0xe8) {
    const api = p.apis[d.target!]
    if (!api) return crash(`call to ${hex(d.target!)}: there is no code there. Crash!`)
    s.calls.push(api.name)
    if (api.print) s.output.push(api.print)
    if (api.ret !== undefined) s.regs.eax = api.ret >>> 0
    s.note = `Called ${api.name}${api.print ? `: it shows "${api.print}"` : ''}${api.ret !== undefined ? `. It returns its answer in eax: ${hex(api.ret)}h` : ''}.`
  } else {
    const dst = REGS[b[1] & 7]
    const src = REGS[(b[1] >> 3) & 7]
    const a = s.regs[dst]
    const c = s.regs[src]
    if (op === 0x39) {
      setFlags((a - c) | 0)
      s.note = `Compared ${dst} (${hex(a)}h) with ${src} (${hex(c)}h): ${s.zf ? 'equal, so ZF = 1' : 'not equal, so ZF = 0'}.`
    } else if (op === 0x85) {
      setFlags(a & c)
      s.note = `test: ${s.zf ? 'the result is zero, so ZF = 1' : 'the result is not zero, so ZF = 0'}.`
    } else {
      s.regs[dst] = (op === 0x01 ? a + c : op === 0x29 ? a - c : op === 0x31 ? a ^ c : c) >>> 0
      if (op !== 0x89) setFlags(s.regs[dst])
      s.note = `${dst} is now ${hex(s.regs[dst])}h.`
    }
  }
  if (next < p.base || next >= p.base + p.bytes.length) return crash(`The program jumped to ${hex(next)}, outside its own code. Crash!`)
  s.ip = next
  return s
}

export function run(p: SimProgram): SimState {
  let s = reset(p)
  while (s.status !== 'done' && s.status !== 'crashed') s = step(p, s)
  return s
}

/** helper for writing mission programs: assemble from a byte string with | separators */
export function prog(base: number, hexBytes: string, apis: SimProgram['apis'], comments?: SimProgram['comments']): SimProgram {
  const bytes = hexBytes.replace(/[^0-9a-fA-F]/g, '').match(/../g)!.map((x) => parseInt(x, 16))
  return { base, bytes, apis, comments }
}

/** A tiny assembler for the same subset, for the "Assemble" box. Returns bytes or an error text. */
export function assemble(p: SimProgram, addr: number, line: string): number[] | string {
  const t = line.trim().toLowerCase().replace(/\s+/g, ' ')
  if (!t) return 'Type an instruction, like: jmp 401020'
  const [mn, ...restParts] = t.split(' ')
  const ops = restParts.join(' ').split(',').map((x) => x.trim()).filter(Boolean)
  const reg = (x: string) => (REGS as readonly string[]).indexOf(x)
  const num = (x: string): number | null => {
    const m = x.replace(/^0x/, '').replace(/h$/, '')
    return /^[0-9a-f]+$/.test(m) ? parseInt(m, 16) >>> 0 : null
  }
  const le = (v: number) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]
  if (mn === 'nop' && !ops.length) return [0x90]
  if (mn === 'ret' && !ops.length) return [0xc3]
  const jcc: Record<string, number> = { je: 0x74, jz: 0x74, jne: 0x75, jnz: 0x75, jl: 0x7c, jge: 0x7d, jmp: 0xeb }
  if (jcc[mn] !== undefined) {
    const target = ops.length === 1 ? num(ops[0]) : null
    if (target === null) return `${mn} needs an address, like: ${mn} ${hex(p.base)}`
    const rel = target - (addr + 2)
    if (rel < -128 || rel > 127) return 'Too far for a short jump (max 127 bytes).'
    return [jcc[mn], rel & 255]
  }
  if (mn === 'call') {
    if (ops.length !== 1) return 'call needs a target.'
    const byName = Object.entries(p.apis).find(([, a]) => a.name.toLowerCase() === ops[0])
    const target = byName ? Number(byName[0]) : num(ops[0])
    if (target === null) return `I don't know "${ops[0]}".`
    return [0xe8, ...le((target - (addr + 5)) >>> 0)]
  }
  if ((mn === 'inc' || mn === 'dec') && ops.length === 1 && reg(ops[0]) >= 0) return [0xff, (mn === 'inc' ? 0xc0 : 0xc8) + reg(ops[0])]
  if (ops.length === 2 && reg(ops[0]) >= 0) {
    const d = reg(ops[0])
    const sr = reg(ops[1])
    const rr: Record<string, number> = { cmp: 0x39, add: 0x01, sub: 0x29, xor: 0x31, mov: 0x89, test: 0x85 }
    if (sr >= 0 && rr[mn] !== undefined) return [rr[mn], 0xc0 | (sr << 3) | d]
    const imm = num(ops[1])
    if (imm !== null) {
      if (mn === 'mov') return [0xb8 + d, ...le(imm)]
      const k: Record<string, number> = { add: 0, sub: 5, cmp: 7 }
      if (k[mn] !== undefined) {
        if (imm > 0x7f) return 'This trainer only knows small numbers (up to 7F) here.'
        return [0x83, 0xc0 | (k[mn] << 3) | d, imm]
      }
    }
  }
  return `I can't assemble "${line.trim()}". This trainer knows: mov, add, sub, xor, cmp, test, inc, dec, jmp, je, jne, jl, jge, call, nop, ret.`
}

/** Write bytes at addr the way x64dbg does with "Fill with NOPs": the rest of the last overwritten instruction becomes NOPs. */
export function patch(p: SimProgram, addr: number, bytes: number[], fill = true): SimProgram {
  const out = [...p.bytes]
  const start = addr - p.base
  if (start < 0 || start + bytes.length > out.length) return p
  let end = addr
  if (fill) {
    while (end < addr + bytes.length) end += decode(p, end).size
  } else end = addr + bytes.length
  for (let i = 0; i < end - addr; i++) if (start + i < out.length) out[start + i] = i < bytes.length ? bytes[i] : 0x90
  return { ...p, bytes: out }
}

/** Build a mission program from source lines: "instruction ; comment". Addresses in jumps are written out by hand. */
export function asm(base: number, apis: SimProgram['apis'], src: string): SimProgram {
  let p: SimProgram = { base, bytes: [], apis, comments: {} }
  for (const raw of src.trim().split('\n')) {
    const [code, comment] = raw.split(';').map((x) => x.trim())
    const addr = base + p.bytes.length
    const out = assemble(p, addr, code)
    if (typeof out === 'string') throw new Error(`${hex(addr)} "${code}": ${out}`)
    p = { ...p, bytes: [...p.bytes, ...out], comments: comment ? { ...p.comments, [addr]: comment } : p.comments }
  }
  return p
}
