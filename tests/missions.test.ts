// Every playable mission must be solvable the way its text says, and the checks must agree with the real targets.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ACTS, ALL, PLAYABLE, findMission } from '@/content/curriculum'
import { ANCHOR_SOURCES } from '@/content/missions/anchor'
import { whitebox } from '@/content/missions/whitebox'
import { checkRegistermePatch, anchorExport, antidebugSerial, ghostSerial, nanoSerial, checkNanoPatch, ringSerial, checkRingPatch, selfmodSerial, checkSelfmodUnsealed, triggerDigest, offvmRun, offvmSerial, checkVmProgram, checkVmSealed, checkKeyfile, checkReversemePatch, keygenmeSerial, vaToOffset, checkGuardPatch, checkOpaquePatch, checkRsaPatch, guardSum, flatSerial, mbaSerial, rsaLicence, opaqueSerial, vmcrackSerial, vmlockSerial } from '@/lib/checks'
import { OPAQUE_BRANCHES } from '@/content/missions/opaque'
import { FLAT_BLOCKS } from '@/content/missions/flat'
import { MBA_CALLS } from '@/content/missions/mba'
import { VM2_HANDLERS } from '@/content/missions/vmlock'
import { VM_HANDLERS } from '@/content/missions/modern'
import { assemble, disassemble, patch, reset, run, step, type SimProgram } from '@/lib/sim'
import type { Step } from '@/content/types'

type Debug = Extract<Step, { kind: 'debug' }>
const debug = (id: string, n: number) => ALL.find((m) => m.id === id)!.steps!.filter((s): s is Debug => s.kind === 'debug')[n]
const asmAt = (p: SimProgram, addr: number, line: string, fill = true) => {
  const b = assemble(p, addr, line)
  if (typeof b === 'string') throw new Error(b)
  return patch(p, addr, b, fill)
}

describe('curriculum', () => {
  it('has unique ids and steps for every playable mission', () => {
    expect(new Set(ALL.map((m) => m.id)).size).toBe(ALL.length)
    for (const m of PLAYABLE) expect(m.steps!.length, m.id).toBeGreaterThan(2)
  })
  it('names only binaries that are in the vault', () => {
    for (const m of ALL) if (m.binary) expect(() => readFileSync(`public/bin/${m.binary}`), m.id).not.toThrow()
  })
  it('serves every extra file a mission links', () => {
    for (const m of ALL) for (const f of m.extras ?? []) expect(() => readFileSync(`public/bin/${f}`), `${m.id} ${f}`).not.toThrow()
  })
  it('points students at downloads, never at paths inside the repository', () => {
    for (const m of PLAYABLE) expect(JSON.stringify(m.steps), m.id).not.toMatch(/targets\/(tools|src|solutions)\//)
  })
  it('has no undecodable byte in any mission program', () => {
    for (const m of PLAYABLE)
      for (const s of m.steps!) if (s.kind === 'debug') expect(disassemble(s.program).every((d) => d.kind !== 'bad'), `${m.id} ${s.title}`).toBe(true)
  })
})

describe('boot camp', () => {
  it('b02: eax ends as 10h', () => {
    const s = debug('b02', 0)
    const end = run(s.program)
    expect(s.goal(end, s.program)).toBe(true)
    expect(end.regs.eax).toBe(0x10)
    expect(s.ask!.answer).toBe('10')
  })
  it('lets every Act 1 mission be finished in the page, as c01 and the Vault promise', () => {
    for (const m of ACTS[1].missions)
      expect(
        (m.steps ?? []).some((s) => (s.kind === 'debug64' && !s.practice) || s.kind === 'hexedit' || s.kind === 'serial'),
        m.id,
      ).toBe(true)
  })
  it('asks for one click on a flag in the trainer debugger, where flags are buttons', () => {
    for (const m of PLAYABLE)
      for (const s of m.steps ?? [])
        if (s.kind === 'debug') expect(JSON.stringify([s.intro, s.task, s.hints]), `${m.id} ${s.title}`).not.toMatch(/double-click (the )?(ZF|SF|flag)/i)
  })
  it('b03: plain run is the badboy, flipping ZF on the je gives the goodboy', () => {
    const s = debug('b03', 1)
    expect(s.goal(run(s.program), s.program)).toBe(false)
    let st = reset(s.program)
    for (let i = 0; i < 3; i++) st = step(s.program, st)
    expect(st.ip).toBe(0x40100c)
    st = { ...st, zf: true }
    while (st.status !== 'done' && st.status !== 'crashed') st = step(s.program, st)
    expect(s.goal(st, s.program)).toBe(true)
  })
  it('b04/b05: the bytes the lessons quote are the bytes the trainer writes', () => {
    const s = debug('b04', 0)
    const at = (line: string, addr = 0x401008) => [...asmAt(s.program, addr, line).bytes.slice(addr - 0x401000, addr - 0x401000 + 6)]
    expect(s.program.bytes[8]).toBe(0x75) // the original jne
    expect(at('je 401011')[0]).toBe(0x74)
    expect(at('jmp 401011')[0]).toBe(0xeb)
    expect(at('nop').slice(0, 2)).toEqual([0x90, 0x90]) // a 2-byte jump becomes two nops
    expect(at('mov eax, 1', 0x401000).slice(0, 5)).toEqual([0xb8, 0x01, 0x00, 0x00, 0x00])
    expect(debug('b05', 0).program.bytes[0]).toBe(0xe8) // call
    // ASCII and little-endian examples of b01
    expect('G'.charCodeAt(0)).toBe(0x47)
    expect(new DataView(new Uint8Array([0xde, 0xc0, 0xad, 0x0b]).buffer).getUint32(0, true)).toBe(0x0badc0de)
    // the jump distance worked out in c02
    expect(0x1400010df - (0x140001040 + 5)).toBe(0x9a)
  })
  it('b01 opens with a crack that the nop its task spells out solves', () => {
    const s = debug('b01', 0)
    expect(ALL.find((m) => m.id === 'b01')!.steps![0]).toBe(s)
    expect(s.goal(run(s.program), s.program)).toBe(false)
    const p = asmAt(s.program, 0x401008, 'nop')
    expect(s.goal(run(p), p)).toBe(true)
  })
  it('b04: nop, je and mov eax,1 all crack it; the original does not', () => {
    const s = debug('b04', 0)
    expect(s.goal(run(s.program), s.program)).toBe(false)
    for (const [addr, line] of [[0x401008, 'nop'], [0x401008, 'je 401011'], [0x401000, 'mov eax, 1']] as const) {
      const p = asmAt(s.program, addr, line)
      expect(s.goal(run(p), p), line).toBe(true)
    }
  })
  it('b05: replacing the call works, patching the je is refused', () => {
    const s = debug('b05', 0)
    const good = asmAt(s.program, 0x401000, 'mov eax, 1')
    expect(s.goal(run(good), good)).toBe(true)
    const lazy = asmAt(s.program, 0x401007, 'nop')
    expect(s.goal(run(lazy), lazy)).toBe(false)
  })
  it('b06: one nop without fill crashes, with fill removes the nag', () => {
    const broken = asmAt(debug('b06', 0).program, 0x401000, 'nop', false)
    expect(run(broken).status).toBe('crashed')
    expect(debug('b06', 0).goal(run(broken), broken)).toBe(true)
    const s = debug('b06', 1)
    expect(s.goal(run(s.program), s.program)).toBe(false)
    const fixed = asmAt(s.program, 0x401000, 'nop')
    expect(fixed.bytes.slice(0, 5)).toEqual([0x90, 0x90, 0x90, 0x90, 0x90])
    expect(s.goal(run(fixed), fixed)).toBe(true)
  })
})

describe('checks on the real targets', () => {
  const orig = () => new Uint8Array(readFileSync('public/bin/reverseme64.exe'))
  const put = (va: number, bytes: number[]) => {
    const f = orig()
    f.set(bytes, vaToOffset(f, va))
    return f
  }
  it('maps addresses to file offsets', () => {
    expect(vaToOffset(orig(), 0x140001040)).toBe(0x440)
  })
  it('reverseme64: the original is called unpatched', () => {
    expect(checkReversemePatch(orig())).toMatch(/unpatched/)
  })
  it('reverseme64: accepts the jmp at 140001040 and the one at 140001046', () => {
    expect(checkReversemePatch(put(0x140001040, [0xe9, 0x9a, 0x00, 0x00, 0x00]))).toBeNull()
    expect(checkReversemePatch(put(0x140001046, [0xe9, 0x94, 0x00, 0x00, 0x00, 0x90, 0x90]))).toBeNull()
  })
  it('reverseme64: explains the patches that do not work', () => {
    expect(checkReversemePatch(put(0x140001044, [0x74]))).toMatch(/next check/)
    expect(checkReversemePatch(put(0x140001044, [0x90, 0x90]))).toMatch(/first badboy/)
    expect(checkReversemePatch(put(0x140001040, [0xe9, 0x00, 0x00, 0x00, 0x00]))).toMatch(/not the goodboy/)
    expect(checkReversemePatch(new Uint8Array(64))).toMatch(/not reverseme64/)
  })
  it('keyfile rules', () => {
    const enc = (s: string) => new TextEncoder().encode(s)
    expect(checkKeyfile(enc('GGGGGGGGGGGGGGGG'))).toBeNull()
    expect(checkKeyfile(enc('GxGxGxGxGxGxGxGx'))).toBeNull()
    expect(checkKeyfile(enc('GGGGGGGG'))).toMatch(/wants more/)
    expect(checkKeyfile(enc('GGGGGGG_________'))).toMatch(/only finds 7/)
    expect(checkKeyfile(new Uint8Array([71, 71, 71, 0, 71, 71, 71, 71, 71, 71, 71, 71, 71, 71, 71, 71]))).toMatch(/only finds 3/)
  })
  it('keygenme64 serials', () => {
    expect(keygenmeSerial('Lena')).toBe('151013-190')
    expect(keygenmeSerial('lena151 fan')).toBe('927798-44C')
    expect(keygenmeSerial('AB')).toBe('17117-C8')
  })
})

describe('Break a VM (vmcrack64.exe)', () => {
  const f = new Uint8Array(readFileSync('public/bin/vmcrack64.exe'))
  const dv = new DataView(f.buffer)

  it('makes the serials the real program accepts', () => {
    // each of these was typed into vmcrack64.exe by targets/solutions/test_vmcrack64.py
    expect(vmcrackSerial('kestrel')).toBe('6F8CF7ED-F837772E')
    expect(vmcrackSerial('mov_eax')).toBe('9E40CC43-277B16A3')
    expect(vmcrackSerial('patchwork')).toBe('3069341B-60748132')
    expect(vmcrackSerial('abc')).toBe('08AEEA2F-21766B7E')
    expect(vmcrackSerial('a'.repeat(32))).toBe('BA01BEF4-2D239BA3')
  })

  it('has the handler table the mission lists, at 14000F110', () => {
    const t = vaToOffset(f, 0x14000f110)
    VM_HANDLERS.forEach(([op, addr], i) => {
      expect(op).toBe(i)
      expect(dv.getBigUint64(t + 8 * i, true).toString(16).toUpperCase()).toBe(addr)
    })
  })

  it('has the bytecode and the dispatcher where the mission says', () => {
    const b = vaToOffset(f, 0x14000f0a0)
    expect([...f.slice(b, b + 9)]).toEqual([0x0a, 0x01, 0x00, 0x03, 0x02, 0x34, 0x12, 0xed, 0x5e])
    expect(f[b + 109]).toBe(0x04) // the second HALT is the last of the 110 bytes
    expect([...f.slice(b + 0x27, b + 0x2a)]).toEqual([0x08, 0xeb, 0xff]) // JMP 0015
    expect([...f.slice(b + 0x55, b + 0x5b)]).toEqual([0x03, 0x06, 0x0d, 0xf0, 0x69, 0x7a])
    const d = vaToOffset(f, 0x140001281)
    expect([...f.slice(d, d + 9)]).toEqual([0x83, 0xe0, 0x0f, 0x48, 0x89, 0xf1, 0xff, 0x14, 0xc7]) // and eax,0F / mov rcx,rsi / call [rdi+rax*8]
    expect([...f.slice(vaToOffset(f, 0x14000111e), vaToOffset(f, 0x14000111e) + 5)]).toEqual([0xe8, 0x5d, 0x00, 0x00, 0x00])
  })

  it('every mission table row has an option', () => {
    const m = findMission('m07')!
    for (const s of m.steps!) if (s.kind === 'table') for (const r of s.rows) expect(s.options).toContain(r.answer)
  })
})

describe('Break a better VM (vmlock64.exe)', () => {
  const f = new Uint8Array(readFileSync('public/bin/vmlock64.exe'))
  const at = (va: number, n: number) => [...f.slice(vaToOffset(f, va), vaToOffset(f, va) + n)]

  it('makes the serials the real program accepts', () => {
    // each of these was typed into vmlock64.exe by targets/solutions/test_vmlock64.py
    expect(vmlockSerial('kestrel')).toBe('C167C395-6A386D37')
    expect(vmlockSerial('mov_eax')).toBe('4B000553-49E56D2F')
    expect(vmlockSerial('patchwork')).toBe('562B92C4-896D8E98')
    expect(vmlockSerial('abc')).toBe('473A351F-AAACEEB4')
    expect(vmlockSerial('a'.repeat(32))).toBe('8F009D26-3D3F7336')
  })

  it('builds the handler table the mission lists', () => {
    // 1400012AE: sixteen times "lea rax, [rip+d]" then "mov [rcx+off], rax"
    const dv = new DataView(f.buffer)
    const seen = new Map<number, string>()
    let va = 0x1400012ae
    for (let i = 0; i < 16; i++) {
      const o = vaToOffset(f, va)
      expect([f[o], f[o + 1], f[o + 2]]).toEqual([0x48, 0x8d, 0x05])
      const target = va + 7 + dv.getInt32(o + 3, true)
      expect([f[o + 7], f[o + 8]]).toEqual([0x48, 0x89])
      const short = f[o + 9] === 0x01 // mov [rcx], rax
      seen.set(short ? 0 : f[o + 10] / 8, target.toString(16).toUpperCase())
      va += short ? 10 : 11
    }
    expect(va).toBe(0x14000135d)
    for (const [op, addr] of VM2_HANDLERS) expect(seen.get(op)).toBe(addr)
  })

  it('has the bytecode, the first dispatch and the shared end block where the mission says', () => {
    expect(at(0x14000f0b0, 7)).toEqual([0x91, 0x47, 0x4a, 0x30, 0xcb, 0x1e, 0xdb])
    expect(at(0x14000139d, 3)).toEqual([0xff, 0x14, 0xc6]) // call [rsi+rax*8]
    expect(at(0x1400013ef, 3)).toEqual([0x6b, 0xd0, 0x6b]) // imul edx, eax, 6B
    expect(at(0x14000141c, 3)).toEqual([0x80, 0xc2, 0x3d]) // add dl, 3D
    expect(at(0x14000142e, 4)).toEqual([0x48, 0xff, 0x24, 0xc1]) // jmp [rcx+rax*8]
    expect(at(0x14000111e, 5)).toEqual([0xe8, 0x5d, 0x00, 0x00, 0x00])
  })

  it('decrypts the way the mission shows by hand', () => {
    const b = vaToOffset(f, 0x14000f0b0)
    const dec = (pc: number, n: number) => {
      let key = (pc * 0x6b + 0xc5) & 0xff
      return [...f.slice(b + pc, b + pc + n)].map((s) => {
        const p = s ^ key
        key = (key + p + 0x3d) & 0xff
        return p
      })
    }
    expect(dec(0, 5)).toEqual([0x54, 0x11, 0xee, 0xff, 0xc0])
    expect(dec(5, 2)).toEqual([0xc2, 0x00])
    expect(dec(0x33, 3).slice(1)).toEqual([0xd8, 0xff])
    expect(dec(0x46, 5).slice(1)).toEqual([0xe1, 0xc3, 0x17, 0x5a])
  })

  it('every table row has an option', () => {
    for (const s of findMission('m08')!.steps!) if (s.kind === 'table') for (const r of s.rows) expect(s.options).toContain(r.answer)
  })
})

describe('Arithmetic that lies (mbacheck64.exe)', () => {
  const f = new Uint8Array(readFileSync('public/bin/mbacheck64.exe'))
  const at = (va: number, n: number) => [...f.slice(vaToOffset(f, va), vaToOffset(f, va) + n)]

  it('makes the serials the real program accepts', () => {
    // each of these was typed into mbacheck64.exe by targets/solutions/test_mbacheck64.py
    expect(mbaSerial('kestrel')).toBe('0F6817B8-8E5E56FF')
    expect(mbaSerial('mov_eax')).toBe('68C89DC9-BBFBE508')
    expect(mbaSerial('patchwork')).toBe('612C8C7C-13041D73')
    expect(mbaSerial('abc')).toBe('FD73593E-0B9373D3')
  })

  it('calls the four functions where the mission says', () => {
    const dv = new DataView(f.buffer)
    for (const [site, fn] of MBA_CALLS) {
      const va = parseInt(site, 16)
      const o = vaToOffset(f, va)
      expect(f[o]).toBe(0xe8)
      expect((va + 5 + dv.getInt32(o + 1, true)).toString(16).toUpperCase()).toBe(fn)
    }
    expect(at(0x1400011f8, 5)).toEqual([0x3d, 0xed, 0xac, 0xef, 0x0d]) // cmp eax, 0DEFACED
    expect(at(0x140001214, 5)).toEqual([0x3d, 0x42, 0xde, 0xc0, 0x5e]) // cmp eax, 5EC0DE42
    expect(at(0x1400011ee, 3)).toEqual([0xc1, 0xc2, 0x07]) // rol edx, 7
    expect(at(0x14000111e, 5)).toEqual([0xe8, 0x5d, 0x00, 0x00, 0x00]) // call 140001180
  })

  it('has the function and the hash the mission lists', () => {
    expect(at(0x1400012d4, 9)).toEqual([0x89, 0xd0, 0x21, 0xc8, 0x01, 0xc0, 0x8d, 0x04, 0x40])
    expect(at(0x140001304, 7)).toEqual([0x8d, 0x04, 0xc8, 0x29, 0xc8, 0x5d, 0xc3])
    expect(at(0x14000123f, 5)).toEqual([0xb8, 0xc5, 0x9d, 0x1c, 0x81]) // mov eax, 811C9DC5
    expect(at(0x140001255, 3)).toEqual([0xc1, 0xc2, 0x0b]) // rol edx, 0B
    expect(at(0x140001258, 6)).toEqual([0x69, 0xc2, 0x93, 0x01, 0x00, 0x01]) // imul eax, edx, 1000193
    expect(at(0x14000125e, 5)).toEqual([0x05, 0x37, 0x9e, 0x00, 0x00]) // add eax, 9E37
  })

  it('every table row has an option', () => {
    for (const s of findMission('m05')!.steps!) if (s.kind === 'table') for (const r of s.rows) expect(s.options).toContain(r.answer)
  })
})

describe('Opaque (opaque64.exe)', () => {
  const f = new Uint8Array(readFileSync('public/bin/opaque64.exe'))
  const at = (va: number, n: number) => [...f.slice(vaToOffset(f, va), vaToOffset(f, va) + n)]
  const patched = (changes: [number, number][]) => {
    const g = f.slice()
    for (const [va, b] of changes) g[vaToOffset(g, va)] = b
    return g
  }

  it('makes the serials the real program accepts', () => {
    // each of these was typed into opaque64.exe by targets/solutions/test_opaque64.py
    expect(opaqueSerial('kestrel')).toBe('E3EB0B0A-C09FC56F')
    expect(opaqueSerial('mov_eax')).toBe('E152000D-E94169D9')
    expect(opaqueSerial('patchwork')).toBe('E73F8DB2-C6738728') // the name that takes the cmovb
    expect(opaqueSerial('abc')).toBe('0DE62F5B-4121A153')
  })

  it('has every decision where the mission says', () => {
    const first: Record<string, number[]> = { je: [0x74], jne: [0x75], cmovb: [0x44, 0x0f, 0x42] }
    for (const [addr, ins] of OPAQUE_BRANCHES) expect(at(parseInt(addr, 16), first[ins].length)).toEqual(first[ins])
    expect(at(0x1400011fc, 2)).toEqual([0x74, 0x0e])
    expect(at(0x140001248, 2)).toEqual([0x75, 0x11])
    expect(at(0x140001296, 2)).toEqual([0x74, 0x0e])
    expect(at(0x140001265, 6)).toEqual([0xb1, 0x01, 0x84, 0xc9, 0x75, 0x0d]) // mov cl,1 / test cl,cl / jne
    expect(at(0x140001211, 6)).toEqual([0x69, 0xc0, 0xb7, 0x6d, 0xdb, 0xb6]) // imul eax, eax, B6DB6DB7
    expect(at(0x14000127c, 6)).toEqual([0x69, 0xc3, 0x91, 0xf4, 0x45, 0x25]) // imul eax, ebx, 2545F491
    expect(at(0x140001282, 3)).toEqual([0xc1, 0xc7, 0x19]) // rol edi, 19
    expect(at(0x140001316, 5)).toEqual([0xc1, 0xc0, 0x09, 0x31, 0xd0]) // rol eax, 9 / xor eax, edx
    expect(at(0x1400012cf, 5)).toEqual([0xb8, 0x09, 0x15, 0x00, 0x00]) // mov eax, 1509
    expect(at(0x14000111e, 5)).toEqual([0xe8, 0x5d, 0x00, 0x00, 0x00])
  })

  it('judges the cleaned binary', () => {
    const jumps: [number, number][] = [[0x1400011fc, 0xeb], [0x140001248, 0xeb], [0x140001296, 0xeb]]
    expect(checkOpaquePatch(f)).toMatch(/unpatched/)
    expect(checkOpaquePatch(patched(jumps))).toBeNull()
    expect(checkOpaquePatch(patched([...jumps, [0x140001269, 0xeb]]))).toBeNull()
    expect(checkOpaquePatch(patched(jumps.slice(0, 2)))).toMatch(/140001296 is still conditional/)
    expect(checkOpaquePatch(patched([...jumps, [0x14000122c, 0x90]]))).toMatch(/real/)
    expect(checkOpaquePatch(patched([...jumps, [0x14000127a, 0xeb]]))).toMatch(/real compares/)
    expect(checkOpaquePatch(patched([[0x1400011fc, 0x90], jumps[1], jumps[2]]))).toMatch(/EB 0E/)
    expect(checkOpaquePatch(new Uint8Array(readFileSync('public/bin/mbacheck64.exe')))).toMatch(/not opaque64/)
  })

  it('every table row has an option', () => {
    for (const s of findMission('m03')!.steps!) if (s.kind === 'table') for (const r of s.rows) expect(s.options).toContain(r.answer)
  })
})

describe('Flattened (flat64.exe)', () => {
  const f = new Uint8Array(readFileSync('public/bin/flat64.exe'))
  const at = (va: number, n: number) => [...f.slice(vaToOffset(f, va), vaToOffset(f, va) + n)]
  const trace = (tag: string) =>
    readFileSync(`targets/solutions/flat64_trace_${tag}.txt`, 'utf8')
      .split(/\r?\n/)
      .filter(Boolean)
      .map((l) => /state=([0-9A-F]+) block=0*([0-9A-F]+)/.exec(l)!.slice(1, 3))

  it('makes the serials the real program accepts', () => {
    // each of these was typed into flat64.exe by targets/solutions/test_flat64.py
    expect(flatSerial('kestrel')).toBe('405AB1EF-1E0BBE2B')
    expect(flatSerial('mov_eax')).toBe('EFF77A49-80808E44')
    expect(flatSerial('patchwork')).toBe('4082B1CF-5587180B')
    expect(flatSerial('abc')).toBe('39D34D87-5938946B')
  })

  it('lists the blocks x64dbg saw, with their states', () => {
    const seen = new Map<string, string>()
    for (const tag of ['bad', 'good', 'half']) for (const [state, block] of trace(tag)) seen.set(block, state.padStart(8, '0'))
    expect(seen.size).toBe(11)
    for (const [addr, state] of FLAT_BLOCKS) expect(seen.get(addr)).toBe(state)
    expect(trace('bad').length).toBe(33)
    expect(trace('half').length).toBe(34)
    expect(trace('bad').slice(-2).map((t) => t[0])).toEqual(['94B2A3C8', 'D17E4F63'])
    const half = trace('half').map((t) => t[0])
    expect(half[half.indexOf('E60B7A91') + 1]).toBe('7F25C8D4')
  })

  it('has the dispatcher and the blocks where the mission says', () => {
    expect(at(0x140001230, 8)).toEqual([0x44, 0x89, 0x7d, 0x04, 0x44, 0x8b, 0x7d, 0x04]) // store and reload the state
    expect(at(0x14000120f, 6)).toEqual([0x41, 0xbf, 0x3a, 0x0c, 0x1f, 0x6b]) // mov r15d, 6B1F0C3A
    expect(at(0x14000121b, 5)).toEqual([0xbe, 0xd4, 0xc8, 0x25, 0x7f]) // mov esi, 7F25C8D4
    expect(at(0x140001319, 7)).toEqual([0x41, 0x81, 0xff, 0xed, 0xe7, 0xf5, 0x0f]) // cmp r15d, 0FF5E7ED
    expect(at(0x140001326, 4)).toEqual([0x44, 0x0f, 0x44, 0xfe]) // cmove r15d, esi
    expect(at(0x14000134e, 7)).toEqual([0x45, 0x69, 0xd2, 0x93, 0x01, 0x00, 0x01]) // imul r10d, r10d, 1000193
    expect(at(0x14000139d, 7)).toEqual([0x45, 0x69, 0xff, 0xb1, 0x79, 0x37, 0x9e]) // imul r15d, r15d, 9E3779B1
    expect(at(0x1400011e9, 5)).toEqual([0xe8, 0x12, 0x00, 0x00, 0x00]) // call 140001200
    // every block but the last ends in a jump back to the dispatcher (140001230, or 14000122D for "result = 0")
    const dv = new DataView(f.buffer)
    const starts = FLAT_BLOCKS.map((b) => parseInt(b[0], 16))
    for (const s of starts.slice(1)) {
      let end = s // the compiler may pad between two blocks
      while (f[vaToOffset(f, end - 5)] !== 0xe9 && s - end < 16) end--
      const o = vaToOffset(f, end - 5)
      expect(f[o]).toBe(0xe9)
      expect([0x140001230, 0x14000122d]).toContain(end + dv.getInt32(o + 1, true))
    }
    // fourteen compares of the state in the dispatcher
    let n = 0
    for (let va = 0x140001238; va < 0x1400012fa; va++) if (at(va, 3).join() === '65,129,255') n++
    expect(n).toBe(14)
  })

  it('every table row has an option', () => {
    for (const s of findMission('m04')!.steps!) if (s.kind === 'table') for (const r of s.rows) expect(s.options).toContain(r.answer)
  })
})

describe('Why keygens died (rsalic64.exe)', () => {
  const f = new Uint8Array(readFileSync('public/bin/rsalic64.exe'))
  const at = (va: number, n: number) => [...f.slice(vaToOffset(f, va), vaToOffset(f, va) + n)]
  const num = (file: string, name: string) =>
    BigInt('0x' + new RegExp(name + ' = int\\(([^)]*?), 16\\)').exec(readFileSync('targets/solutions/' + file, 'utf8'))![1].replace(/[^0-9A-F]/g, ''))
  const le = (n: bigint) => Array.from({ length: 128 }, (_, i) => Number((n >> BigInt(8 * i)) & 0xffn))
  const withKey = (bytes: number[]) => {
    const g = f.slice()
    g.set(bytes, vaToOffset(g, 0x14000f0a0))
    return g
  }
  const pow = (b: bigint, e: bigint, m: bigint) => {
    let r = 1n
    for (b %= m; e > 0n; e >>= 1n, b = (b * b) % m) if (e & 1n) r = (r * b) % m
    return r
  }

  it('signs the licences the patched program accepts', () => {
    // targets/solutions/test_rsalic64.py typed licences from the same key into the patched program
    expect(rsaLicence('kestrel')).toMatch(/^0E69D77C07F444DA[0-9A-F]{232}D4C03D4C$/)
    expect(rsaLicence('abc')).toMatch(/^A0C3A52AD5D1EDA8[0-9A-F]{232}E85A761E$/)
    const n = num('rsalic64_crewkey.py', 'N')
    for (const name of ['kestrel', 'mov_eax', 'patchwork']) {
      const m = pow(BigInt('0x' + rsaLicence(name)), 65537n, n).toString(16).padStart(256, '0')
      expect(m).toBe('0001' + 'f'.repeat(250 - 2 * name.length) + '00' + [...name].map((c) => c.charCodeAt(0).toString(16)).join(''))
    }
  })

  it('holds the vendor key and the RSA code where the mission says', () => {
    expect(at(0x14000f0a0, 128)).toEqual(le(num('rsalic64_vendor.py', 'N')))
    expect(vaToOffset(f, 0x14000f0a0)).toBe(0xd8a0)
    expect(at(0x1400013a1, 6)).toEqual([0x41, 0xbf, 0x01, 0x00, 0x01, 0x00]) // mov r15d, 10001
    expect(at(0x1400013c4, 4)).toEqual([0x45, 0x0f, 0xa3, 0xf7]) // bt r15d, r14d
    expect(at(0x14000146b, 5)).toEqual([0xb8, 0xff, 0x03, 0x00, 0x00]) // mov eax, 3FF
    expect(at(0x14000131e, 6)).toEqual([0x41, 0xb8, 0x80, 0x00, 0x00, 0x00]) // mov r8d, 80
    // the genuine licence of the lesson checks out with the public key alone
    const m = pow(num('rsalic64_vendor.py', 'KESTREL'), 65537n, num('rsalic64_vendor.py', 'N')).toString(16)
    expect(m).toBe('1' + 'f'.repeat(236) + '00' + '6b65737472656c')
  })

  it('judges the patched program', () => {
    const crew = le(num('rsalic64_crewkey.py', 'N'))
    expect(checkRsaPatch(f)).toMatch(/still Blinksoft/)
    expect(checkRsaPatch(withKey(crew))).toBeNull()
    expect(checkRsaPatch(withKey([...crew].reverse()))).toMatch(/backwards/)
    expect(checkRsaPatch(withKey(crew.map((b, i) => (i === 5 ? b ^ 1 : b))))).toMatch(/neither/)
    const jumped = withKey(crew)
    jumped[vaToOffset(jumped, 0x14000132f)] = 0x31
    expect(checkRsaPatch(jumped)).toMatch(/compare after memcmp/)
    expect(checkRsaPatch(new Uint8Array(readFileSync('public/bin/flat64.exe')))).toMatch(/not rsalic64/)
  })
})

describe('Guards guarding guards (guard64.exe)', () => {
  const f = new Uint8Array(readFileSync('public/bin/guard64.exe'))
  const at = (va: number, n: number) => [...f.slice(vaToOffset(f, va), vaToOffset(f, va) + n)]
  const crewN = BigInt('0x' + /N = int\(([^)]*?), 16\)/.exec(readFileSync('targets/solutions/rsalic64_crewkey.py', 'utf8'))![1].replace(/[^0-9A-F]/g, ''))
  const crewBytes = Array.from({ length: 128 }, (_, i) => Number((crewN >> BigInt(8 * i)) & 0xffn))
  const FNS = [0x140001000, 0x1400010e0, 0x1400011c0, 0x1400012a0]
  const crack = (stubs: number[], swap = true) => {
    const g = f.slice()
    if (swap) g.set(crewBytes, vaToOffset(g, 0x14000f000))
    for (const k of stubs) g.set([0x31, 0xc0, 0xc3], vaToOffset(g, FNS[k]))
    return g
  }
  const dword = (g: Uint8Array, va: number) => new DataView(g.buffer).getUint32(vaToOffset(g, va), true)

  it('has the table, the guards and the call sites where the mission says', () => {
    expect(vaToOffset(f, 0x140015000)).toBe(0x12400)
    expect(vaToOffset(f, 0x14000f000)).toBe(0xdc00)
    expect(vaToOffset(f, 0x1400010e0)).toBe(0x4e0)
    expect([0, 4, 8, 12, 16].map((o) => dword(f, 0x140015000 + o))).toEqual([0xf000, 0x80, 0xd09ad39a, 0x12a0, 0x768])
    expect([24, 28, 36, 40].map((o) => dword(f, 0x140015000 + o))).toEqual([0x1000, 0x1c0, 0x11c0, 0xe0])
    expect(at(0x14000190a, 5)).toEqual([0xe8, 0xf1, 0xf6, 0xff, 0xff]) // call 140001000
    expect(at(0x14000190f, 6)).toEqual([0x31, 0x85, 0xa0, 0x00, 0x00, 0x00]) // xor [rbp+A0], eax
    expect(at(0x140001029, 5)).toEqual([0xb9, 0x67, 0xe6, 0x09, 0x6a]) // mov ecx, 6A09E667
    expect(at(0x140001043, 4)).toEqual([0x44, 0x0f, 0xb6, 0x08]) // movzx r9d, byte [rax]
    expect(at(0x1400019e7, 1)).toEqual([0xe8]) // call memcmp
    // the sealed numbers are what the guards compute over the shipped file
    for (let g = 0; g < 4; g++) {
      const start = vaToOffset(f, 0x140000000 + dword(f, 0x140015000 + 12 * g))
      expect(guardSum(f.subarray(start, start + dword(f, 0x140015004 + 12 * g)), g)).toBe(dword(f, 0x140015008 + 12 * g))
    }
    expect(guardSum(new Uint8Array(crewBytes), 0)).toBe(0xca3907a7) // the number quoted for way two
  })

  it('judges cracks the way the real program does', () => {
    // targets/solutions/test_guard64.py ran all sixteen stub subsets on the real exe: only all four pass
    expect(checkGuardPatch(f)).toMatch(/still Blinksoft/)
    expect(checkGuardPatch(crack([]))).toMatch(/guard at 140001000 still fires/)
    expect(checkGuardPatch(crack([0]))).toMatch(/guard at 1400011C0 still fires/)
    expect(checkGuardPatch(crack([0, 2]))).toMatch(/guard at 1400012A0 still fires/)
    expect(checkGuardPatch(crack([0, 2, 3]))).toMatch(/guard at 1400010E0 still fires/)
    for (let mask = 0; mask < 16; mask++) {
      const stubs = [0, 1, 2, 3].filter((k) => mask & (1 << k))
      expect(checkGuardPatch(crack(stubs)) === null, String(stubs)).toBe(mask === 15)
    }
    // way two: guards alive, row 1 of the table resealed
    const resealed = crack([])
    new DataView(resealed.buffer).setUint32(vaToOffset(resealed, 0x140015008), 0xca3907a7, true)
    expect(checkGuardPatch(resealed)).toBeNull()
    // a software breakpoint left in the file is a changed byte
    const cc = crack([0, 1, 2, 3], false)
    expect(checkGuardPatch(cc)).toMatch(/still Blinksoft/)
    expect(checkGuardPatch(new Uint8Array(readFileSync('public/bin/rsalic64.exe')))).toMatch(/not guard64/)
  })
})

describe('Denuvo-style: bound to the machine (anchor64.exe)', () => {
  const f = new Uint8Array(readFileSync('public/bin/anchor64.exe'))
  const at = (va: number) => va - 0x140001000 + 0x400
  const bytes = (va: number, n: number) => [...f.subarray(at(va), at(va) + n)].map((b) => b.toString(16).padStart(2, '0')).join(' ')

  it('export codes match the real program (targets/solutions/test_anchor64.py)', () => {
    expect(anchorExport('hello')).toBe('DCA2EA74-67A1335D')
    expect(anchorExport('kestrel')).toBe('A3ACCB41-4F34EF5B')
  })

  it('the code the lesson quotes is in the file', () => {
    expect(bytes(0x140001829, 2)).toBe('0f a2')
    expect(bytes(0x14000183b, 2)).toBe('0f a2')
    expect(bytes(0x1400022a7, 2)).toBe('0f a2')
    expect(bytes(0x140001b55, 9)).toBe('65 48 8b 04 25 60 00 00 00')
    expect(bytes(0x140001a85, 7)).toBe('8b 14 25 60 02 fe 7f')
    expect(bytes(0x140002294, 12)).toBe('44 69 0c 25 60 02 fe 7f b1 79 37 9e')
    expect(bytes(0x1400022a0, 9)).toBe('b8 01 00 00 00 31 c9 0f a2')
    expect(bytes(0x140001964, 5)).toBe('35 79 5b 3d 1f')
    for (const va of [0x14000191a, 0x14000199f, 0x140001a74, 0x140001b4d, 0x140001bc4]) expect(bytes(va, 1)).toBe('c3')
    let hits = 0
    for (let i = 0x400; i < 0x400 + 0xe986 - 1; i++) if (f[i] === 0x0f && f[i + 1] === 0xa2) hits++
    expect(hits).toBe(3)
  })

  it('the guard table is where the lesson says', () => {
    const dv = new DataView(f.buffer, f.byteOffset, f.byteLength)
    expect(dv.getUint32(0x13800, true)).toBe(0x10120)
    expect(dv.getUint32(0x13800 + 12 + 4, true)).toBe(0x158d)
  })

  it('the licence and the box file are served', () => {
    expect(readFileSync('public/bin/blinknote.lic').length).toBe(128)
    expect(readFileSync('public/bin/kestrel_box.txt', 'utf8')).toMatch(/KESTREL-PC/)
  })

  it('the source table matches the collectors', () => {
    expect(ANCHOR_SOURCES.map((r) => r[0])).toEqual(['140001820', '140001920', '1400019A0', '140001A80', '140001B50'])
  })
})

describe('The key is in the tables (wbaes64.exe)', () => {
  const f = new Uint8Array(readFileSync('public/bin/wbaes64.exe'))
  const hex = (off: number, n: number) => [...f.subarray(off, off + n)].map((b) => b.toString(16).padStart(2, '0')).join(' ')

  it('the cipher loads the tables from the addresses the lesson gives', () => {
    expect(hex(0x415, 7)).toBe('4c 8d 1d e4 cf 00 00') // lea r11, [14000E000]
    expect(hex(0x41e, 7)).toBe('4c 8d 05 db 0f 03 00') // lea r8, [140032000]
    expect(hex(0x433, 4)).toBe('49 c1 e2 0e') // shl r10, 0E
    expect(f.length).toBe(291328)
  })

  it('no S-box and no key in the file', () => {
    const find = (needle: number[]) => {
      outer: for (let i = 0; i + needle.length <= f.length; i++) {
        for (let j = 0; j < needle.length; j++) if (f[i + j] !== needle[j]) continue outer
        return i
      }
      return -1
    }
    expect(find([0x63, 0x7c, 0x77, 0x7b, 0xf2, 0x6b, 0x6f, 0xc5])).toBe(-1)
    expect(find([0x0f, 0x5f, 0xcb, 0x1e, 0xed, 0xaf, 0xa6, 0x82])).toBe(-1)
    expect(find([0x25, 0x17, 0xe7, 0xb4, 0x36, 0x66, 0x77, 0x3b])).toBe(-1)
  })

  it('the answers the lesson checks are the ones targets/solutions/test_wbaes64.py proved', () => {
    const answers = whitebox.steps.flatMap((s) => (s.kind === 'hex' ? s.rounds.map((r) => r.answer) : []))
    expect(answers).toEqual(['1', '4', '10', '63', '2', '80', '2517E7B43666773BF75DAE032A8437C8', '0F5FCB1EEDAFA68252C07A4B88D3A31C', 'OFFBY1 owns you!'])
  })
})

describe('Triggers (trigger64.exe)', () => {
  const f = new Uint8Array(readFileSync('public/bin/trigger64.exe'))
  const hex = (va: number, n: number) => [...f.subarray(va - 0x140001000 + 0x400, va - 0x140001000 + 0x400 + n)].map((b) => b.toString(16).padStart(2, '0')).join(' ')

  it('digests match the real program (targets/solutions/test_trigger64.py)', () => {
    expect(triggerDigest('kestrel')).toBe('C9F53678')
    expect(triggerDigest('offby1')).toBe('4A28834D')
    expect(triggerDigest('patchwork')).toBe('ACAE1B79')
    expect(triggerDigest('nuked')).toBe('057AAB95')
  })

  it('the code the lesson quotes is in the file', () => {
    expect(hex(0x140002fb3, 6)).toBe('0f 84 95 00 00 00')
    expect(hex(0x140002fe0, 2)).toBe('75 6c')
    expect(hex(0x140002fac, 5)).toBe('e8 8f fe ff ff') // call decode
    expect(hex(0x140002f9c, 5)).toBe('e8 2f fe ff ff') // call name_hash
    expect(hex(0x140001052, 4)).toBe('41 83 f8 16')
    expect(hex(0x140001081, 8)).toBe('44 0f b6 0d e8 4f 01 00') // movzx r9d, byte ptr [140016071]
    expect(hex(0x140001089, 7)).toBe('44 32 0d e7 4f 01 00') // xor r9b, byte ptr [140016077]
  })

  it('the session files are served', () => {
    expect(readFileSync('public/bin/workload.txt', 'utf8').split(/\s+/).filter(Boolean).length).toBe(900)
    expect(readFileSync('public/bin/short.txt', 'utf8').split(/\s+/).filter(Boolean).length).toBe(12)
  })
})

describe('Build a VM (vmhost64.exe)', () => {
  const vectors = JSON.parse(readFileSync('targets/solutions/offvm_vectors.json', 'utf8')) as { code: string; name: string; a: number; b: number; out: string }[]
  const bytes = (hexs: string) => new Uint8Array((hexs.match(/../g) ?? []).map((h) => parseInt(h, 16)))

  it('the site VM prints what the real host printed, for every recorded run', () => {
    expect(vectors.length).toBeGreaterThan(100)
    for (const v of vectors) expect(offvmRun(bytes(v.code), v.name, v.a, v.b), v.code).toBe(v.out)
  })

  it('the test programs of the lesson', () => {
    const run = (h: string) => offvmRun(bytes(h), 'kestrel', 0x11111111, 0x22222222)
    expect(run('01341200000110000000070E08080601FF0000000500')).toBe('halt 01226241: rejected')
    expect(run('02010202040A020103000000030902060200070E01000000000F0400')).toBe('halt 666666F1: rejected')
    expect(run('01000000000A0002000A0109010C160009010101000000050E0A010309000803040A000BE5FF090000')).toBe('halt 01EAA853: rejected')
  })

  it('the upload checker', () => {
    expect(offvmSerial('kestrel')).toEqual([0xb726b85b, 0xa2f070ba])
    const plain = vectors.find((v) => !v.code.startsWith('4f564d31') && v.out.endsWith('accepted'))!
    const sealed = vectors.find((v) => v.code.startsWith('4f564d31') && v.out.endsWith('accepted'))!
    expect(checkVmProgram(bytes(plain.code))).toBeNull()
    expect(checkVmSealed(bytes(sealed.code))).toBeNull()
    expect(checkVmProgram(bytes(sealed.code))).toMatch(/sealed container/)
    expect(checkVmSealed(bytes(plain.code))).toMatch(/OVM1/)
    expect(checkVmProgram(bytes('010100000000'))).toMatch(/accepts a wrong first half/) // always says yes
    expect(checkVmProgram(bytes('010000000000'))).toMatch(/must halt with 1/) // always says no
    expect(checkVmProgram(bytes('04'))).toMatch(/stack underflow/)
  })
})

describe('Debugger detected (antidebug64.exe)', () => {
  const f = new Uint8Array(readFileSync('public/bin/antidebug64.exe'))
  const hex = (va: number, n: number) => [...f.subarray(va - 0x140001000 + 0x400, va - 0x140001000 + 0x400 + n)].map((b) => b.toString(16).padStart(2, '0')).join(' ')

  it('serials match the real program (test_antidebug64.py and the x64dbg sessions)', () => {
    expect(antidebugSerial('kestrel')).toBe('6103C230-02D73E3C')
    expect(antidebugSerial('offby1')).toBe('01A30AD5-CBFAE749')
    expect(antidebugSerial('mov_eax')).toBe('CC8F1471-01BB462D')
    expect(antidebugSerial('nfo')).toBe('798ECFFE-CFF81192')
    expect(antidebugSerial('patchwork')).toBe('C0DC91B8-478E7534')
  })

  it('the code the lesson quotes is in the served file', () => {
    expect(hex(0x14000102a, 2)).toBe('74 16')
    expect(hex(0x140001164, 9)).toBe('65 48 8b 04 25 60 00 00 00')
    expect(hex(0x14000113e, 2)).toBe('31 fa')
    expect(hex(0x14000111e, 5)).toBe('e8 bd 02 00 00')
    expect(hex(0x1400013f3, 5)).toBe('ba 11 00 00 00')
    expect(hex(0x140001395, 7)).toBe('c7 45 d0 10 00 10 00')
    for (const va of [0x140001187, 0x14000118d, 0x1400011f1, 0x140001224, 0x140001258, 0x140001357, 0x1400013cf]) expect(hex(va, 2)).toMatch(/^(31|01) (0d|05)$/)
    expect([...f.subarray(0x11e00, 0x11e04)]).toEqual([0xf7, 0x50, 0x1c, 0xb1])
  })
})

describe('No imports, no strings (ghost64.exe)', () => {
  const f = new Uint8Array(readFileSync('public/bin/ghost64.exe'))
  const hex = (va: number, n: number) => [...f.subarray(va - 0x140001000 + 0x400, va - 0x140001000 + 0x400 + n)].map((b) => b.toString(16).padStart(2, '0')).join(' ')

  it('serials match the real program (test_ghost64.py)', () => {
    expect(ghostSerial('kestrel')).toBe('4965C104-33E8CEDD')
    expect(ghostSerial('KESTREL')).toBe('4965C104-33E8CEDD')
    expect(ghostSerial('offby1')).toBe('04A9C976-5ED64BBA')
    expect(ghostSerial('mov_eax')).toBe('F3107BA5-87730034')
    expect(ghostSerial('nfo')).toBe('AE1508B7-A53FE6E8')
  })

  it('the code the lesson quotes is in the served file', () => {
    expect(f.length).toBe(5632)
    expect(hex(0x140001058, 2)).toBe('0f 05')
    expect(hex(0x1400010a2, 5)).toBe('ba 9f cb f5 73')
    expect(hex(0x1400010b2, 5)).toBe('ba 37 80 6e 53')
    expect(hex(0x1400010c2, 5)).toBe('ba 1f 39 e8 37')
    expect(hex(0x1400010d5, 5)).toBe('ba 6d b9 6d 74')
    expect(hex(0x1400010f3, 5)).toBe('ba 79 87 8f 19')
    expect(hex(0x140001319, 7)).toBe('41 81 f8 a2 50 36 7e')
    expect(hex(0x14000142a, 6)).toBe('41 bf ed e7 f5 0f')
    expect(hex(0x140001486, 6)).toBe('81 38 4c 8b d1 b8')
    expect(hex(0x1400011d0, 7)).toBe('41 81 f6 ed c5 10 6b')
    expect(hex(0x140001216, 3)).toBe('39 4d 14')
    expect(hex(0x14000122a, 4)).toBe('44 39 75 18')
  })
})

describe('Nanomites (nano64.exe)', () => {
  const f = new Uint8Array(readFileSync('public/bin/nano64.exe'))
  const put = (g: Uint8Array, va: number, bytes: number[]) => g.set(bytes, va - 0x140001000 + 0x400)
  const jcc = (va: number, cc: number, target: number) => {
    const d = target - (va + 6)
    return [0x0f, 0x80 | cc, d & 0xff, (d >> 8) & 0xff, (d >> 16) & 0xff, (d >> 24) & 0xff]
  }
  const SITES: [number, number, number][] = [
    [0x14000100e, 4, 0x140001059], [0x140001016, 2, 0x140001026], [0x14000101e, 7, 0x140001026], [0x14000103b, 5, 0x14000104a],
    [0x14000105d, 0xc, 0x14000108d], [0x14000106d, 5, 0x14000108d], [0x140001081, 5, 0x14000108d],
  ]
  const fixed = () => {
    const g = f.slice()
    for (const [va, cc, target] of SITES) put(g, va, jcc(va, cc, target))
    return g
  }

  it('serials match the real program (test_nano64.py)', () => {
    expect(nanoSerial('kestrel')).toBe('726CE78A-01161046')
    expect(nanoSerial('KESTREL')).toBe('726CE78A-01161046')
    expect(nanoSerial('offby1')).toBe('17E5247A-39681CF6')
    expect(nanoSerial('mov_eax')).toBe('0CCB2C5B-F86C3F92')
    expect(nanoSerial('nfo')).toBe('33BDC0F2-25F91874')
  })

  it('the served file has ten holes and a sealed table', () => {
    for (const [va] of SITES) expect([...f.subarray(va - 0x140001000 + 0x400, va - 0x140001000 + 0x406)]).toEqual([0xcc, 0x90, 0x90, 0x90, 0x90, 0x90])
    expect([...f.subarray(0xd800, 0xd80c)]).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 10, 0, 0, 0])
    expect([...f.subarray(0xd800 + 0x170, 0xd800 + 0x178)]).toEqual([0x00, 0xf0, 0x00, 0x40, 0x01, 0, 0, 0])
  })

  it('the upload checker', () => {
    expect(checkNanoPatch(f)).toMatch(/still a breakpoint at 14000100E/)
    expect(checkNanoPatch(fixed())).toBeNull()
    const short = fixed()
    put(short, 0x140001016, [0x72, 0x0e, 0x90, 0x90, 0x90, 0x90]) // jb short, same target
    expect(checkNanoPatch(short)).toBeNull()
    const cond = fixed()
    put(cond, 0x14000105d, jcc(0x14000105d, 0xe, 0x14000108d))
    expect(checkNanoPatch(cond)).toMatch(/14000105D has the wrong condition/)
    const dist = fixed()
    put(dist, 0x140001081, jcc(0x140001081 - 6, 5, 0x14000108d))
    expect(checkNanoPatch(dist)).toMatch(/140001081 has the right condition but lands at 140001093/)
    const half = fixed()
    put(half, 0x14000103b, [0xcc, 0x90, 0x90, 0x90, 0x90, 0x90])
    expect(checkNanoPatch(half)).toMatch(/14000103B/)
    expect(checkNanoPatch(new Uint8Array(100))).toMatch(/not a Windows program/)
  })
})

describe('Ring 0 is watching (ringwatch.sys, ring64.exe)', () => {
  const sys = new Uint8Array(readFileSync('public/bin/ringwatch.sys'))
  const exe = new Uint8Array(readFileSync('public/bin/ring64.exe'))
  const u32 = (f: Uint8Array, o: number) => (f[o] | (f[o + 1] << 8) | (f[o + 2] << 16) | (f[o + 3] << 24)) >>> 0
  const at = (va: number) => va - 0x180001000 + 0x400
  const bytes = (va: number, n: number) => [...sys.slice(at(va), at(va) + n)].map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ')

  it('serials match the loaded driver (test_ring64.py, run in the lab VM)', () => {
    expect(ringSerial('kestrel')).toBe('DFFB0D6D-CD2C0760')
    expect(ringSerial('kestrel', true)).toBe('0C4B6D6D-AFF96760')
    expect(ringSerial('offby1')).toBe('5452D9EB-48D20A5D')
    expect(ringSerial('mov_eax')).toBe('AE274602-24BAD8BF')
    expect(ringSerial('nfo')).toBe('7A3FAE02-90E6D85F')
    expect(ringSerial('patchwork', true)).toBe('1314578F-C886633E')
    expect(ringSerial('KESTREL')).not.toBe(ringSerial('kestrel'))
  })

  it('the driver is the file the text describes', () => {
    const pe = u32(sys, 0x3c)
    expect(sys[pe + 24 + 68] | (sys[pe + 24 + 69] << 8)).toBe(1) // subsystem: native
    expect(u32(sys, pe + 24 + 16)).toBe(0x1000) // entry point RVA
    expect(u32(sys, pe + 24 + 112 + 4 * 8 + 4)).toBeGreaterThan(0) // it carries a signature
    expect(bytes(0x180001074, 4)).toBe('48 89 46 70') // mov [rsi+70], rax
    expect(bytes(0x180001086, 7)).toBe('48 89 86 E0 00 00 00') // mov [rsi+E0], rax
    expect(bytes(0x180001094, 4)).toBe('48 89 46 68') // mov [rsi+68], rax
    expect(bytes(0x180001196, 6)).toBe('81 F9 08 20 22 00') // cmp ecx, 222008
    expect(bytes(0x1800011a2, 6)).toBe('81 F9 04 20 22 00')
    expect(bytes(0x1800011aa, 6)).toBe('81 F9 00 20 22 00')
    expect(bytes(0x180001209, 4)).toBe('41 83 FF 28') // input must be 28h bytes
    expect(bytes(0x180001338, 6)).toBe('F7 C1 3A 08 00 00') // test ecx, 83A
    expect(bytes(0x180001340, 6)).toBe('81 E1 C5 F7 FF FF')
    expect(bytes(0x18000137d, 10)).toBe('B8 EE FF C0 30 B9 EE 9F 70 E3') // the two keys
    expect(bytes(0x18000138a, 6)).toBe('41 B8 47 4E 49 52')
    expect(bytes(0x1800013ab, 7)).toBe('41 69 C0 93 01 00 01')
    expect(bytes(0x18000140a, 4)).toBe('41 C1 C0 09') // rol r8d, 9
    expect(0x83a).toBe(2 | 8 | 0x10 | 0x20 | 0x800)
    const wide = (t: string) => [...t].flatMap((c) => [c.charCodeAt(0), 0])
    const has = (needle: number[]) => sys.some((_, i) => needle.every((b, j) => sys[i + j] === b))
    expect(has(wide('\\Device\\BlinkShield'))).toBe(true)
    expect(has(wide('\\DosDevices\\BlinkShield'))).toBe(true)
  })

  it('control codes decode as the text says', () => {
    const ctl = (type: number, fn: number, method: number, access: number) => ((type << 16) | (access << 14) | (fn << 2) | method) >>> 0
    expect(ctl(0x22, 0x800, 0, 0)).toBe(0x222000)
    expect(ctl(0x22, 0x801, 0, 0)).toBe(0x222004)
    expect(ctl(0x22, 0x802, 0, 0)).toBe(0x222008)
    expect(ctl(0x22, 0x900, 0, 0)).toBe(0x222400)
    expect((0xe0 - 0x70) / 8).toBe(14)
    expect(0x70 + 3 * 8).toBe(0x88)
  })

  it('patch check: only the three patches run against the driver pass', () => {
    expect([...exe.slice(0x628, 0x631)]).toEqual([0x81, 0x7d, 0xf8, 0xde, 0xc0, 0x0d, 0x60, 0x75, 0x58])
    const p = (a: number, b: number) => { const g = exe.slice(); g[0x62f] = a; g[0x630] = b; return checkRingPatch(g) }
    expect(checkRingPatch(exe)).toMatch(/Nothing changed/)
    expect(p(0x90, 0x90)).toBeNull()
    expect(p(0x75, 0x00)).toBeNull()
    expect(p(0xeb, 0x00)).toBeNull()
    expect(p(0x74, 0x58)).toMatch(/turns it around/)
    expect(p(0xeb, 0x58)).toMatch(/fall through/)
    expect(p(0x90, 0x58)).toMatch(/Not a patch we ran/)
    const g = exe.slice(); g[0x62b] = 0xdf
    expect(checkRingPatch(g)).toMatch(/compare/)
    expect(checkRingPatch(new Uint8Array(readFileSync('public/bin/nano64.exe')))).not.toBeNull()
    expect(checkRingPatch(new Uint8Array(10))).toMatch(/not a Windows program/)
  })
})

describe('Code that changes itself (selfmod64.exe)', () => {
  const f = new Uint8Array(readFileSync('public/bin/selfmod64.exe'))
  const BLINK = 0x11c00
  const STUB = 0x11e00
  const rol = (v: number, n: number) => ((v << n) | (v >>> (32 - n))) >>> 0
  const key = (g: Uint8Array) => { let s = 0x5e1f0d00; for (let i = 0; i < 0x105; i++) s = (rol(s, 3) + g[STUB + i]) >>> 0; return s }
  const plainOf = (g: Uint8Array, k: number) => { const out = g.slice(); for (let i = 0; i < 0x94; i++) out[BLINK + i] ^= ((k >>> (8 * (i & 3))) + i * 0x3d) & 0xff; return out }
  const hex = (g: Uint8Array, o: number, n: number) => [...g.slice(o, o + n)].map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ')

  it('serials match the real program (test_selfmod64.py)', () => {
    expect(selfmodSerial('kestrel')).toBe('AB7BD553-E9EE7F60')
    expect(selfmodSerial('offby1')).toBe('2796134F-79C3E575')
    expect(selfmodSerial('mov_eax')).toBe('EEEBA6B0-E3821712')
    expect(selfmodSerial('nfo')).toBe('74183349-FD5C6ECB')
    expect(selfmodSerial('KESTREL')).not.toBe(selfmodSerial('kestrel'))
    expect((0xc403d3b3 ^ 0x6f7806e0) >>> 0).toBe(0xab7bd553) // the hex step: h xor k
    expect(rol(0xc0def00d, 7)).toBe(0x6f7806e0)
  })

  it('the file is what the text says', () => {
    expect(hex(f, BLINK, 8)).toBe('B8 FA E6 BC E5 1C 8D 8F')
    expect(key(f)).toBe(0xf67dae00)
    const p = plainOf(f, key(f))
    expect(hex(p, BLINK, 6)).toBe('B8 11 11 11 11 C3')
    expect(f[BLINK + 0x10]).toBe(0x85)
    expect(p[BLINK + 0x10]).toBe(0x55)
    expect(0xcc ^ 0x85 ^ 0x55).toBe(0x1c) // what a CC at 140016010 is decrypted into
    expect(hex(p, BLINK + 0x5f, 6)).toBe('89 05 9C FF FF FF') // mov [140016001], eax
    expect(0x140016065 - 0x64).toBe(0x140016001)
    expect(hex(f, STUB + 0x38, 5)).toBe('E8 43 00 00 00')
    expect(hex(f, STUB + 0x4c, 5)).toBe('E8 6F 00 00 00')
    expect(hex(f, STUB + 0x59, 5)).toBe('E8 B2 EF FF FF')
    expect(f[STUB + 0x6c]).toBe(0xe8)
    expect(hex(f, STUB + 0xef, 3)).toBe('44 30 18') // xor [rax], r11b
    // the two wrong keys from the debugger runs: a CC where the breakpoint was
    const withCc = (o: number) => { const g = f.slice(); g[STUB + o] = 0xcc; return key(g) }
    expect(withCc(0x59)).toBe(0xf67dadc8)
    expect(withCc(0x3d)).toBe(0x07ddae01)
    expect(withCc(0x5e)).toBe(0xf789ae00)
  })

  it('unsealed check: accepts the two layouts that were run, explains the rest', () => {
    expect(checkSelfmodUnsealed(f)).toMatch(/still encrypted/)
    const p = plainOf(f, key(f))
    expect(checkSelfmodUnsealed(p)).toMatch(/Switch the decryption off/)
    const a = p.slice(); a.fill(0x90, STUB + 0x4c, STUB + 0x51); a.fill(0x90, STUB + 0x6c, STUB + 0x71)
    expect(checkSelfmodUnsealed(a)).toBeNull()
    const b = p.slice(); b[STUB + 0xc0] = 0xc3
    expect(checkSelfmodUnsealed(b)).toBeNull()
    const c = p.slice(); c.fill(0x90, STUB + 0x4c, STUB + 0x51)
    expect(checkSelfmodUnsealed(c)).toMatch(/both, or neither/)
    const d = plainOf(f, 0xf67dadc8); d.fill(0x90, STUB + 0x4c, STUB + 0x51); d.fill(0x90, STUB + 0x6c, STUB + 0x71)
    expect(checkSelfmodUnsealed(d)).toMatch(/Wrong key/)
    expect(checkSelfmodUnsealed(new Uint8Array(readFileSync('public/bin/nano64.exe')))).toMatch(/not selfmod64/)
  })
})

describe('c05 Kill the nag (registerme64.exe)', () => {
  const exe = new Uint8Array(readFileSync('public/bin/registerme64.exe'))
  const put = (g: Uint8Array, va: number, hex: string) => { const o = vaToOffset(g, va); hex.match(/../g)!.forEach((h, i) => (g[o + i] = parseInt(h, 16))); return g }
  const with_ = (...ps: [number, string][]) => ps.reduce((g, [va, hex]) => put(g, va, hex), exe.slice())
  it('has the bytes the mission quotes', () => {
    expect([...exe.slice(0x423, 0x425)]).toEqual([0x75, 0x1c])
    expect(vaToOffset(exe, 0x140014028)).toBe(0x11a28)
    expect([...exe.slice(0x5a2, 0x5a4)]).toEqual([0xff, 0x15])
    const dv = new DataView(exe.buffer)
    expect(dv.getUint32(0x3c, true)).toBe(0x78)
    expect(dv.getUint16(0x7c, true)).toBe(0x8664)
    expect(dv.getUint16(0x90, true)).toBe(0x20b)
    expect(dv.getUint32(0xa0, true)).toBe(0x11f0)
    expect(dv.getUint16(0xd6, true)).toBe(0x8100)
  })
  it('accepts every pair of patches the proof ran, and tells the half ones apart', () => {
    for (const s of [[0x140001023, 'eb'], [0x140014028, '01']] as [number, string][])
      for (const c of [[0x14000118c, 'eb1a'], [0x1400011a2, '909090909090']] as [number, string][]) expect(checkRegistermePatch(with_(s, c))).toBeNull()
    expect(checkRegistermePatch(exe)).toMatch(/Nothing changed/)
    expect(checkRegistermePatch(with_([0x140001023, 'eb']))).toMatch(/closing nag still shows/)
    expect(checkRegistermePatch(with_([0x140014028, '01']))).toMatch(/never asks the variable/)
    expect(checkRegistermePatch(with_([0x14000118c, 'eb1a']))).toMatch(/starting nag still shows/)
    expect(checkRegistermePatch(with_([0x140001023, '74']))).toMatch(/both nags still show/)
    expect(checkRegistermePatch(new Uint8Array(readFileSync('public/bin/trial64.exe')))).toMatch(/not registerme64/)
  })
})

