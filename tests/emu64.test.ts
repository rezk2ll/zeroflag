// The browser CPU runs the real reverseme64.exe and keygenme64.exe and must behave like the programs do on Windows.
import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { checkCleanerPatch, checkKeyfile, checkMenustudioPatch, checkPhonebookPatch, checkPlannerPatch, checkRegistermePatch, checkReversemePatch, checkTrialPatch, keygenmeSerial } from '@/lib/checks'
import { Emu, NOW, assemble64, iniGet, iniSet, initIced } from '@/lib/emu64'

const file = new Uint8Array(readFileSync('public/bin/reverseme64.exe'))
const enc = (s: string) => new TextEncoder().encode(s)
const START = 0x140001000
const go = (files: Record<string, Uint8Array> = {}, patch?: (e: Emu) => void) => {
  const e = new Emu(file, { start: START, files })
  patch?.(e)
  e.run()
  return e
}

beforeAll(() => initIced(readFileSync('node_modules/iced-x86/iced_x86_bg.wasm')))

describe('reverseme64.exe in the browser CPU', () => {
  it('disassembles like the real thing', () => {
    const e = new Emu(file, { start: START })
    const rows = e.listing(0x140001025, 0x14000104f)
    expect(rows.map((r) => r.text)).toEqual([
      'lea rcx, [0x14000E000]',
      'mov edx, 0x80000000',
      'mov r8d, 1',
      'xor r9d, r9d',
      'call qword ptr [<CreateFileA>]',
      'cmp rax, 0xFFFFFFFFFFFFFFFF',
      'jne 0x14000104F',
      'lea rdx, [0x14000E00C]',
      'jmp 0x1400010BF',
    ])
    expect(rows[0].comment).toBe('"Keyfile.dat"')
  })
  it('c01: a plain run in the page passes the run step', async () => {
    const { findMission } = await import('@/content/curriculum')
    const s = findMission('c01')!.steps!.find((x) => x.kind === 'debug64')!
    if (s.kind !== 'debug64') throw new Error('no debug64 step')
    const e = go()
    expect(s.goal({ status: e.status, boxes: e.boxes.map((b) => b.text), exitCode: e.exitCode, patched: false, hasFiles: false })).toBe(true)
    expect(s.goal({ status: 'paused', boxes: [], exitCode: 0, patched: false, hasFiles: false })).toBe(false)
  })
  it('no keyfile: first badboy, exit code 1', () => {
    const e = go()
    expect(e.status).toBe('exited')
    expect(e.boxes.map((b) => b.text)).toEqual(['Evaluation period out of date. Purchase new license'])
    expect(e.exitCode).toBe(1)
    expect(e.decode(e.rip).bad).toBe(true) // where it stopped is not code: asking must not throw
    expect(e.calls[0]).toMatch(/CreateFileA\("Keyfile.dat"\).*not found/)
  })
  it('keyfiles: agrees with checkKeyfile on every case', () => {
    const cases = ['GGGGGGGGGGGGGGGG', 'GxGxGxGxGxGxGxGx', 'GGGGGGGG', 'GGGGGGG_________', 'hello world, this is long', 'GGG\0GGGGGGGGGGGGG', 'G'.repeat(70), 'x'.repeat(62) + 'GGGGGGGG']
    for (const c of cases) {
      const e = go({ 'Keyfile.dat': enc(c) })
      const good = e.boxes.some((b) => b.text.startsWith('You really did it'))
      expect(e.status, c).toBe('exited')
      expect(good, JSON.stringify(c)).toBe(checkKeyfile(enc(c)) === null)
      if (!good) expect(e.boxes[0].text).toBe('Keyfile is not valid. Sorry.')
    }
  })
  it('patches: agrees with checkReversemePatch', () => {
    const tries: [number, string][] = [
      [0x140001040, 'jmp 0x1400010DF'],
      [0x140001046, 'jmp 0x1400010DF'],
      [0x140001044, 'je 0x14000104F'],
      [0x140001044, 'nop'],
    ]
    for (const [va, line] of tries) {
      const e = go({}, (x) => x.patch(va, assemble64(va, line) as number[]))
      const good = e.boxes.some((b) => b.text.startsWith('You really did it'))
      expect(good, line).toBe(checkReversemePatch(e.patchedFile()) === null)
    }
    const e = go({}, (x) => x.patch(0x140001040, assemble64(0x140001040, 'jmp 0x1400010DF') as number[]))
    expect(Array.from(e.bytes(0x140001040, 5))).toEqual([0xe9, 0x9a, 0, 0, 0])
    expect(e.exitCode).toBe(0)
  })
  it('F7 on a Windows call runs it in one step and says why', () => {
    const e = new Emu(file, { start: START })
    e.run(new Set([0x14000103a]))
    e.stepInto()
    expect(e.rip).toBe(0x140001040)
    expect(e.note).toMatch(/^CreateFileA is Windows code/)
    expect(e.note).toMatch(/CreateFileA\("Keyfile.dat"\)/)
  })
  it('F7 on a plain instruction is a plain step', () => {
    const e = new Emu(file, { start: START })
    e.stepInto()
    expect(e.rip).toBe(0x140001001)
    expect(e.note).not.toMatch(/Windows code/)
  })
  it('mul with one operand fills rdx:rax', () => {
    const e = new Emu(file, { start: START })
    // mov rax, -1 / mov edx, 3 / mul rdx
    e.patch(START, [0x48, 0xc7, 0xc0, 0xff, 0xff, 0xff, 0xff, 0xba, 0x03, 0x00, 0x00, 0x00, 0x48, 0xf7, 0xe2], false)
    for (let k = 0; k < 3; k++) e.step()
    expect([e.regs[0], e.regs[2], e.cf]).toEqual([0xfffffffffffffffdn, 2n, true])
  })
  it('lea keeps the low bits of a sum below zero', () => {
    const e = new Emu(file, { start: START })
    e.patch(START, [0x31, 0xc9, 0x44, 0x8d, 0x41, 0xd0], false) // xor ecx, ecx / lea r8d, [rcx-0x30]
    e.step()
    e.step()
    expect(e.regs[8]).toBe(0xffffffd0n)
  })
  it('bytes that are no instruction crash the program, with the address', () => {
    const e = go({}, (x) => x.patch(0x140001040, [0x06], false)) // 06 is not valid in 64-bit code
    expect(e.status).toBe('crashed')
    expect(e.note).toMatch(/Illegal instruction at 140001040/)
  })
})

describe('assemble64', () => {
  it('encodes what patches need', () => {
    const b = (a: number, s: string) => (assemble64(a, s) as number[]).map((x) => x.toString(16).padStart(2, '0')).join(' ')
    expect(b(0x140001044, 'jne 0x14000104F')).toBe('75 09')
    expect(b(0x140001000, 'je 0x140002000')).toBe('0f 84 fa 0f 00 00')
    expect(b(0x140001000, 'mov eax, 1')).toBe('b8 01 00 00 00')
    expect(b(0x140001000, 'mov rax, -1')).toBe('48 c7 c0 ff ff ff ff')
    expect(b(0x140001000, 'xor r9d, r9d')).toBe('45 31 c9')
    expect(b(0x140001000, 'mov rdi, rax')).toBe('48 89 c7')
    expect(b(0x140001000, 'cmp rax, -1')).toBe('48 83 f8 ff')
    expect(b(0x140001000, 'test eax, eax')).toBe('85 c0')
    expect(b(0x140001000, 'mov al, 1')).toBe('b0 01')
    expect(b(0x140001000, 'mov r8b, 0xff')).toBe('41 b0 ff')
    expect(typeof assemble64(0x140001000, 'paddd xmm0, xmm1')).toBe('string')
  })
})

describe('registerme64.exe in the browser CPU', () => {
  const rm = new Uint8Array(readFileSync('public/bin/registerme64.exe'))
  const boxes = (patch?: (e: Emu) => void) => {
    const e = new Emu(rm, { start: 0x140001000 })
    patch?.(e)
    e.run()
    return e
  }
  const put = (e: Emu, at: number, line: string) => {
    const b = assemble64(at, line)
    if (typeof b === 'string') throw new Error(b)
    e.patch(at, b)
  }
  it('shows both nags, around a window that closes at once', () => {
    const e = boxes()
    expect(e.status, e.note).toBe('exited')
    expect(e.boxes.map((b) => b.title)).toEqual(['RegisterMe 64 - starting nag', 'RegisterMe 64 - closing nag'])
    expect(e.calls).toContain('GetMessageA → 0 (you closed the window)')
  })
  it('the crack the mission teaches kills both, and the file passes the hand-in check', () => {
    const e = boxes((x) => {
      put(x, 0x140001023, 'jmp 0x140001041')
      put(x, 0x14000118c, 'jmp 0x1400011a8')
    })
    expect(e.boxes).toEqual([])
    expect(e.exitCode).toBe(0)
    expect(checkRegistermePatch(e.patchedFile())).toBeNull()
  })
})

describe('phonebook64.exe in the browser CPU', () => {
  const pb = new Uint8Array(readFileSync('public/bin/phonebook64.exe'))
  const names = ['Ada', 'Grace', 'Alan', 'Linus', 'Ken', 'Dennis']
  const clicks = [...names.map((n) => ({ id: 101, type: { 100: n } })), ...Array.from({ length: 5 }, () => ({ id: 102 }))]
  const use = (patch?: (e: Emu) => void) => {
    const e = new Emu(pb, { start: 0x140001000, clicks })
    patch?.(e)
    e.run()
    const [entries, groups] = [...e.windows.values()].filter((w) => w.cls === 'LISTBOX').map((w) => w.items)
    return { e, entries, groups }
  }
  const put = (e: Emu, at: number, line: string) => {
    const b = assemble64(at, line)
    if (typeof b === 'string') throw new Error(b)
    e.patch(at, b, true)
  }
  it('the trial: four entries, three groups, a nag for each extra click, and the red line', () => {
    const { e, entries, groups } = use()
    expect(e.status, e.note).toBe('exited')
    expect(entries).toEqual(names.slice(0, 4))
    expect(groups).toEqual(['Group 1', 'Group 2', 'Group 3'])
    expect(e.boxes.map((b) => b.text.split('\n')[0])).toEqual([
      ...Array(2).fill('The unregistered version is limited to 4 entries.'),
      ...Array(2).fill('The unregistered version is limited to 3 groups.'),
    ])
    expect(e.drawn).toEqual(['Thank you for trying PhoneBook 64. Please register!'])
    expect(e.windows.values().next().value?.text).toBe('PhoneBook 64 - UNREGISTERED VERSION')
  })
  it('the three jumps from the mission lift both limits and the red line', () => {
    const { e, entries, groups } = use((x) => {
      put(x, 0x1400013c3, 'jmp 0x1400014db')
      put(x, 0x140001480, 'jmp 0x1400014a2')
      put(x, 0x1400013fb, 'jmp 0x14000143f')
    })
    expect(e.boxes).toEqual([])
    expect(entries).toEqual(names)
    expect(groups).toHaveLength(5)
    expect(e.drawn).toEqual([])
    expect(checkPhonebookPatch(e.patchedFile())).toMatch(/title/i)
  })
  it('a run writes the program data, and none of it counts as a patch', () => {
    expect(use().e.patches().size).toBe(0)
  })
  it('the title edited in the dump survives a restart and passes the hand-in', () => {
    const jumps = (x: Emu) => {
      put(x, 0x1400013c3, 'jmp 0x1400014db')
      put(x, 0x140001480, 'jmp 0x1400014a2')
      put(x, 0x1400013fb, 'jmp 0x14000143f')
    }
    const half = use((x) => {
      jumps(x)
      x.poke(0x14000f00c, [...enc('PhoneBook 64')])
    }).e
    expect(half.windows.values().next().value?.text).toBe('PhoneBook 64 - UNREGISTERED VERSION')
    const first = use((x) => {
      jumps(x)
      x.poke(0x14000f00c, [...enc('PhoneBook 64'), ...Array(23).fill(0)])
    }).e
    const again = new Emu(pb, { start: 0x140001000, clicks }, first.patches())
    again.run()
    expect(again.windows.values().next().value?.text).toBe('PhoneBook 64')
    expect(again.isPatched(0x14000f00c)).toBe(false)
    expect(again.isPatched(0x14000f00c + 12)).toBe(true)
    expect(checkPhonebookPatch(again.patchedFile())).toBeNull()
  })
})

describe('trial64.exe in the browser CPU', () => {
  const tr = new Uint8Array(readFileSync('public/bin/trial64.exe'))
  const run = (files: Record<string, Uint8Array>, patch?: string) => {
    const e = new Emu(tr, { start: 0x140001000, files })
    if (patch) {
      const b = assemble64(0x1400010d7, patch)
      if (typeof b === 'string') throw new Error(b)
      e.patch(0x1400010d7, b, true)
    }
    e.run()
    return e
  }
  it('counts its runs in trial.dat, and the sixth one is over', () => {
    let files: Record<string, Uint8Array> = {}
    const seen: string[][] = []
    for (let k = 0; k < 6; k++) {
      const e = run(files)
      expect(e.status, e.note).toBe('exited')
      seen.push(e.boxes.map((b) => b.text.split('\n')[0]))
      files = e.files
    }
    expect(seen[0]).toEqual(['This is run 1 of your 5 trial runs.'])
    expect(seen[4]).toEqual(['This is run 5 of your 5 trial runs.'])
    expect(seen[5]).toEqual(['Your trial period is over.', 'Buy Trial 64 today and get rid of this ugly closing screen!'])
    expect([...files['trial.dat']]).toEqual([6, 0, 0, 0])
  })
  it('the clean fix zeroes the counter it loads: every run is run 1, and the file passes the hand-in check', () => {
    const e = run({ 'trial.dat': new Uint8Array([9, 0, 0, 0]) }, 'xor r15d, r15d')
    expect(e.boxes.map((b) => b.text)).toEqual(['This is run 1 of your 5 trial runs.'])
    expect(checkTrialPatch(e.patchedFile())).toBeNull()
  })
})

describe('cleaner64.exe in the browser CPU', () => {
  const cl = new Uint8Array(readFileSync('public/bin/cleaner64.exe'))
  const serial = (name: string) => {
    let h = 0x5c64
    for (const ch of name) h = (h * 33 + (ch.charCodeAt(0) | 0x20)) >>> 0
    return `SC-${String(h % 1000000).padStart(6, '0')}`
  }
  const use = (code: string, patch?: [number, string][]) => {
    const e = new Emu(cl, { start: 0x140001000, clicks: [{ id: 102, type: { 100: 'patchwork', 101: code } }, { id: 103 }] })
    for (const [at, line] of patch ?? []) {
      const b = assemble64(at, line)
      if (typeof b === 'string') throw new Error(b)
      e.patch(at, b, true)
    }
    e.run()
    expect(e.status, e.note).toBe('exited')
    return e
  }
  it('catches its own ud2 and runs on', () => {
    const e = use('SC-000000')
    expect(e.calls.some((c) => c.startsWith('EXCEPTION_ILLEGAL_INSTRUCTION at 140001030'))).toBe(true)
    expect(e.calls).toContain('the handler said EXCEPTION_CONTINUE_EXECUTION → on at 140001032')
    expect(e.boxes.map((b) => b.text)).toEqual(['Invalid registration code.', 'SpyCleaner 64\nThis copy is NOT registered.'])
  })
  it('the right code is written to cleaner.ini, and the real check reads it back', () => {
    const e = use(serial('patchwork'))
    expect(e.boxes.map((b) => b.text)).toEqual(['Registration successful. Thank you!', 'SpyCleaner 64\nRegistered version.'])
    expect(iniGet(String.fromCharCode(...e.files['cleaner.ini']), 'License', 'Serial')).toBe(serial('patchwork'))
  })
  it('the front door alone is caught by the doublecheck', () => {
    const e = use('SC-000000', [[0x1400014b7, 'nop']])
    expect(e.boxes.map((b) => b.text.split('\n')[0])).toEqual(['Registration successful. Thank you!', 'Your registration information could not be verified.', 'SpyCleaner 64'])
    expect(e.boxes.at(-1)?.text).toContain('NOT registered')
  })
  it('mov al, 1 / ret at the real check registers it, and passes the hand-in check', () => {
    const e = use('SC-000000', [
      [0x140001690, 'mov al, 1'],
      [0x140001692, 'ret'],
    ])
    expect(e.boxes.at(-1)?.text).toBe('SpyCleaner 64\nRegistered version.')
    expect(checkCleanerPatch(e.patchedFile())).toBeNull()
  })
  it('reads and writes ini text', () => {
    const t = iniSet(iniSet('', 'License', 'Name', 'a'), 'license', 'NAME', 'b')
    expect(t).toBe('[License]\r\nNAME=b\r\n')
    expect(iniGet(t, 'LICENSE', 'name')).toBe('b')
    expect(iniGet(t, 'Other', 'name')).toBeUndefined()
  })
})

describe('planner64.exe in the browser CPU', () => {
  const pl = new Uint8Array(readFileSync('public/bin/planner64.exe'))
  const use = (files: Record<string, Uint8Array>, patch?: [number, string][]) => {
    const e = new Emu(pl, { start: 0x140001000, files, clicks: [{ id: 102, type: { 100: 'Lena', 101: '12345' } }] })
    for (const [at, line] of patch ?? []) {
      const b = assemble64(at, line)
      if (typeof b === 'string') throw new Error(b)
      e.patch(at, b, true)
    }
    e.run()
    expect(e.status, e.note).toBe('exited')
    return e
  }
  const status = (e: Emu) => [...e.windows.values()].find((w) => w.id === 103)?.text
  it('lies about a short serial', () => {
    const e = use({})
    expect(e.boxes.map((b) => b.text)).toEqual(['Error 0x1F: task database index is damaged.'])
    expect(status(e)).toBe('Status: unregistered (max. 10 tasks)')
  })
  it('three nopped jumps and mov cl, 1 reach the goodboy through the table, and the key file keeps it registered', () => {
    const e = use({}, [
      [0x14000142f, 'nop'],
      [0x140001439, 'nop'],
      [0x140001443, 'nop'],
      [0x1400014ae, 'mov cl, 1'],
      [0x1400014b1, 'nop'],
    ])
    expect(e.boxes.map((b) => b.text)).toEqual(['Thank you! TaskPlanner 64 is now registered.'])
    expect(String.fromCharCode(...e.files['taskplanner.key'])).toBe('Lena')
    expect(status(e)).toBe('Status: registered')
    expect(checkPlannerPatch(e.patchedFile())).toBeNull()
    expect(status(use(e.files))).toBe('Status: registered')
  })
})

describe('menustudio64.exe in the browser CPU', () => {
  const ms = new Uint8Array(readFileSync('public/bin/menustudio64.exe'))
  // first run 40 days ago, and the expired flag set
  const first = NOW - 40n * 864000000000n
  const expired = Uint8Array.from([...Array.from({ length: 8 }, (_, k) => Number((first >> BigInt(k * 8)) & 0xffn)), 1, 0, 0, 0])
  const use = (files: Record<string, Uint8Array>, patch?: [number, string][]) => {
    const e = new Emu(ms, { start: 0x140001000, files, clicks: [{ id: 102, type: { 100: 'lol' } }] })
    for (const [at, line] of patch ?? []) {
      const b = assemble64(at, line)
      if (typeof b === 'string') throw new Error(b)
      e.patch(at, b, true)
    }
    e.run()
    expect(e.status, e.note).toBe('exited')
    return e
  }
  const texts = (e: Emu) => [...e.windows.values()].map((w) => w.text)
  it('a fresh folder gets a 30-day trial, an expired one says so, and a bad code is refused', () => {
    expect(texts(use({}))).toContain('This is a 30-day trial. You have 30 days left.')
    const e = use({ 'menustudio.dat': expired })
    expect(texts(e)).toContain('Your trial period has expired. Please register to continue.')
    expect(e.boxes.map((b) => b.text)).toEqual(['This registration code is not valid.'])
  })
  it('sums the digits with SSE the way the CPU does: 60 passes, 59 does not', () => {
    const code = (c: string) => {
      const e = new Emu(ms, { start: 0x140001000, files: { 'menustudio.dat': expired }, clicks: [{ id: 102, type: { 100: c } }] })
      e.run()
      return e.boxes.map((b) => b.text)
    }
    expect(code('MS64-9999-6666')).toEqual(['Thank you for registering MenuStudio 64!'])
    expect(code('MS64-9999-6665')).toEqual(['This registration code is not valid.'])
  })
  it('the cave makes any code count, passes the hand-in check, and the next start is registered', () => {
    const e = use({ 'menustudio.dat': expired }, [
      [0x14000e4f0, 'mov eax, 4'],
      [0x14000e4f5, 'add rsp, 0x28'],
      [0x14000e4f9, 'jmp 0x140001998'],
      [0x140001991, 'jmp 0x14000e4f0'],
    ])
    expect(e.boxes.map((b) => b.text)).toEqual(['Thank you for registering MenuStudio 64!'])
    expect(checkMenustudioPatch(e.patchedFile())).toBeNull()
    const again = use(e.files, [
      [0x14000e4f0, 'mov eax, 4'],
      [0x14000e4f5, 'add rsp, 0x28'],
      [0x14000e4f9, 'jmp 0x140001998'],
      [0x140001991, 'jmp 0x14000e4f0'],
    ])
    expect(texts(again)[0]).toBe('MenuStudio 64 - [Untitled] - registered')
  })
})

describe('keygenme64.exe in the browser CPU', () => {
  const kg = new Uint8Array(readFileSync('public/bin/keygenme64.exe'))
  const CHECK = 0x140001350
  const check = (name: string, serial: string) => {
    const e = new Emu(kg, { start: CHECK, fields: { 106: name, 107: serial } })
    e.run()
    return e
  }
  it('builds the serial keygenmeSerial computes, on the scalar and the SSE loop', () => {
    for (const name of ['abc', 'tester', 'kestrel', 'mov_eax', 'patchwork', 'byte_bandit_1234']) {
      const e = check(name, 'nope')
      expect(e.status, `${name}: ${e.note}`).toBe('exited')
      expect(e.calls.find((c) => c.startsWith('wsprintfA'))).toContain(`"${keygenmeSerial(name)}"`)
      expect(e.boxes.map((b) => b.text)).toEqual(['Sorry, wrong serial. Try again!'])
    }
  })
  it('takes the right serial, and asks for both fields', () => {
    expect(check('patchwork', keygenmeSerial('patchwork')).boxes.map((b) => b.text)).toEqual(['Well done! Now write a keygen :)'])
    expect(check('', '').boxes.map((b) => b.text)).toEqual(['Please enter a name and a serial.'])
  })
  it('formats like wsprintfA', () => {
    const e = new Emu(kg, { start: CHECK })
    const args = [4294967295n, 0x1f4n, 65n, -5n & 0xffffffffffffffffn, 0x1f4n]
    expect(e.sprintf('%u-%X %c %d %08x %%', (k) => args[k])).toBe('4294967295-1F4 A -5 000001f4 %')
  })
})
