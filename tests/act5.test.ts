// Act 5: the capstone and the other jobs. What the missions quote from a tool must be that tool's real output.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DROPPER_CONFIG, GLASSHOUSE_PHRASE, SPRITE_DEBUG, checkDropperConfig, checkGlasshouseDump, checkProtected, checkSpritePoc, spriteRun } from '@/lib/checks'
import { createHash } from 'node:crypto'
import { h01 } from '@/content/missions/h01'
import { h02 } from '@/content/missions/h02'
import { h03 } from '@/content/missions/h03'
import { h04 } from '@/content/missions/h04'

type Step = { kind: string; body?: string; rounds?: { answer: string }[] }
const answers = (m: { steps: unknown[] }) => (m.steps as Step[]).filter((s) => s.kind === 'hex').flatMap((s) => s.rounds!.map((r) => r.answer))
const fixture = (n: string) => readFileSync(`tests/fixtures/${n}`, 'utf8').replace(/\r/g, '')
const text = (n: string) => readFileSync(n, 'utf8').replace(/\r/g, '')
const bodyOf = (m: { steps: unknown[] }) => (m.steps as Step[]).map((s) => s.body ?? '').join('\n')
/** every line of the fenced blocks with this language tag ('' = no tag), trimmed */
const quoted = (m: { steps: unknown[] }, lang: string) => {
  const out: string[] = []
  for (const s of m.steps as Step[]) {
    let open: string | null = null
    for (const line of (s.body ?? '').split('\n')) {
      if (line.startsWith('```')) open = open === null ? line.slice(3).trim() : null
      else if (open === lang && line.trim()) out.push(line.trim())
    }
  }
  return out
}
const hexOf = (f: Uint8Array, off: number, n: number) => [...f.slice(off, off + n)].map((b) => b.toString(16).padStart(2, '0')).join(' ')

describe('h01 Operation Glasshouse (glasshouse64.exe)', () => {
  const exe = new Uint8Array(readFileSync('public/bin/glasshouse64.exe'))
  const dump = new Uint8Array(readFileSync('tests/fixtures/glasshouse/dump.bin'))
  const runs = fixture('glasshouse/runs.txt').split('\n').map((l) => l.trim())
  const body = bodyOf(h01)
  it('prints the three tools that ran, and serves the same files', () => {
    for (const f of ['glasshouse_dump.js', 'glasshouse_map.py', 'glasshouse_emu.py']) {
      expect(body, f).toContain(text(`targets/tools/${f}`))
      expect(text(`public/bin/${f}`)).toBe(text(`targets/tools/${f}`))
    }
    for (const f of ['glasshouse64.exe', 'glasshouse.lic', 'press_box.txt', ...h01.extras!]) expect(readFileSync(`public/bin/${f}`).length).toBeGreaterThan(0)
  })
  it('quotes only output the proof run really gave, and the sheet as served', () => {
    const sheet = text('public/bin/press_box.txt').split('\n').map((l) => l.trim())
    const q = quoted(h01, '')
    expect(q.length).toBeGreaterThan(60)
    for (const l of q) expect(runs.includes(l) || sheet.includes(l), l).toBe(true)
  })
  it('is packed on disk and unpacked in the dump', () => {
    expect(exe.length).toBe(89600)
    expect(dump.length).toBe(0x1d000)
    // the packer's rolling XOR (key 51h, step 0Fh) over the code section, undone, is the code in the dump
    let k = 0x51
    let same = 0
    for (let i = 0; i < 0xf000; i++) {
      if ((exe[0x400 + i] ^ k) === dump[0x1000 + i]) same++
      k = (k + 0x0f) & 0xff
    }
    expect(same).toBe(0xf000)
    expect(hexOf(exe, 0x400 + 0x1290, 4)).not.toBe(hexOf(dump, 0x2290, 4))
    expect(hexOf(dump, 0x272d, 2)).toBe('0f a2') // the late CPUID in the vault function
    expect(hexOf(dump, 0x271a, 12)).toBe('44 69 04 25 60 02 fe 7f b1 79 37 9e') // imul r8d, [7FFE0260], 9E3779B1
  })
  it('accepts the dump and names what is wrong with other files', () => {
    expect(checkGlasshouseDump(dump)).toBeNull()
    expect(checkGlasshouseDump(exe)).toContain('packed file')
    expect(checkGlasshouseDump(dump.slice(0, 500))).toContain('118784')
    const early = dump.slice()
    for (let i = 0x1000; i < 0x10000; i++) early[i] ^= 0x33
    expect(checkGlasshouseDump(early)).toContain('not decrypted')
    const noiat = dump.slice()
    noiat.fill(0, 0x15098, 0x150a0)
    expect(checkGlasshouseDump(noiat)).toContain('import slots')
  })
  it('asks for what the runs show', () => {
    const line = (start: string) => runs.find((l) => l.startsWith(start))!
    expect(line('vault phrase:')).toBe(`vault phrase: ${GLASSHOUSE_PHRASE}`)
    expect(runs).toContain(`Vault phrase: ${GLASSHOUSE_PHRASE}`) // the real program, licensed for the VM, played to the end
    expect(line('room 5')).toBe('room 5  0AABD94  13 lights')
    expect(runs).toContain('140002790   1262 bytes  uses 65537, the RSA exponent')
    expect(runs).toContain('1400150A0  KERNEL32.DLL!GetVolumeInformationA')
    expect(runs).toContain('50 functions in the exception table')
    expect(answers(h01)).toEqual(['140002790', '140002640', '1400150a0', '50', '13', '61a55e5d', GLASSHOUSE_PHRASE.toLowerCase()])
    // the three wrong phrases differ from the right one and from each other
    const phrases = runs.filter((l) => l.startsWith('vault phrase:'))
    expect(phrases.length).toBe(4)
    expect(new Set(phrases).size).toBe(4)
  })
})

describe('h02 Write the protector (greets64.exe)', () => {
  const exe = new Uint8Array(readFileSync('public/bin/greets64.exe'))
  const prot = new Uint8Array(readFileSync('tests/fixtures/protector/protected.exe'))
  const runs = fixture('protector/runs.txt').split('\n').map((l) => l.trim())
  const body = bodyOf(h02)
  const find = (f: Uint8Array, s: string) => Buffer.from(f).indexOf(s)
  /** what protector.py does, to make other keys without leaving the test */
  const protect = (key: number, step: number) => {
    const f = prot.slice()
    for (let i = 0; i < 0xcb16; i++) f[0x400 + i] = exe[0x400 + i] ^ ((key + i * step) & 0xff)
    f[0x11e00 + 13] = key
    f[0x11e00 + 17] = step
    return f
  }
  it('prints the skeleton and the attack that ran, and serves the same files', () => {
    for (const f of ['protector_skeleton.py', 'crew_attack.py']) {
      expect(body, f).toContain(text(`targets/tools/${f}`))
      expect(text(`public/bin/${f}`)).toBe(text(`targets/tools/${f}`))
    }
    // the skeleton is the finished protector with four holes: every line outside the TODO blocks is in both
    const full = text('targets/tools/protector.py').split('\n')
    const skel = text('targets/tools/protector_skeleton.py').split('\n')
    const missing = skel.filter((l) => !full.includes(l))
    expect(missing.length).toBeLessThan(16)
    expect(missing.filter((l) => l.includes('TODO') || l.startsWith('#')).length).toBe(missing.length)
  })
  it('quotes only output the proof run really gave', () => {
    const q = quoted(h02, '').filter((l) => !/^(48|B9|B0|30|04|FF|75|E9) /i.test(l))
    expect(q.length).toBeGreaterThan(20)
    for (const l of q) expect(runs.includes(l), l).toBe(true)
  })
  it('has the bytes and numbers it talks about', () => {
    expect(hexOf(exe, 0x48e, 10)).toBe('48 b9 30 46 46 42 59 31 2d 4b')
    expect(exe.length).toBe(73216)
    expect(find(exe, '0FFBY1-K')).toBe(0x490)
    expect(find(prot, '0FFBY1-K')).toBe(-1)
    expect(find(prot, 'greets fly')).toBe(find(exe, 'greets fly'))
    expect(find(exe, 'greets fly')).toBeGreaterThan(0xd000) // in .rdata
    const dv = new DataView(exe.buffer, exe.byteOffset)
    expect(dv.getUint32(0x78 + 24 + 16, true)).toBe(0x1480) // entry point
    expect([8, 12, 20, 36].map((o) => dv.getUint32(0x78 + 24 + 240 + o, true))).toEqual([0xcb16, 0x1000, 0x400, 0x60000020])
    expect(dv.getUint16(0x78 + 6, true)).toBe(7)
    expect(dv.getUint16(0x78 + 24 + 70, true) & 0x40).toBe(0) // DYNAMIC_BASE off
    expect(dv.getUint32(0x78 + 24 + 112 + 9 * 8, true)).toBeGreaterThan(0) // a TLS directory
    expect(hexOf(exe, 0x10a60, 24)).toBe('00 15 00 40 01 00 00 00 80 15 00 40 01 00 00 00 00 00 00 00 00 00 00 00') // the two callbacks, then the end
    expect(hexOf(prot, 0x11e00, 30)).toBe('48 8d 15 f9 8f fe ff b9 16 cb 00 00 b0 a7 30 02 04 1d 48 ff c2 ff c9 75 f5 e9 62 94 fe ff')
    expect(0x18000 + 7 - 0x10000 + 0xfe8ff9 - 0xff0000).toBe(0x1000) // lea: 18007 + FFFE8FF9 (mod 2^32) = 1000
    expect((0x18000 + 30 + 0xfffe9462) >>> 0).toBe(0x1480)
    const crashed = runs.filter((l) => l.startsWith('key ') && l.includes('exit code') && !l.includes('greets printed'))
    expect(crashed.length).toBe(5)
    expect(new Set(crashed.map((l) => l.split('exit code ')[1].slice(0, 8))).size).toBe(3)
    expect(answers(h02)).toEqual(['249', '140001480', 'c0000005', '5'])
  })
  it('lets a correct protector through with any key, and names each mistake', () => {
    expect(checkProtected(prot)).toBeNull()
    for (const [k, s] of [[0x51, 0x0f], [0, 1], [0xff, 0xff], [0x3c, 0x80]]) expect(checkProtected(protect(k, s))).toBeNull()
    expect(checkProtected(exe)).toContain('naked file')
    expect(checkProtected(protect(0x5a, 0))).toContain('step 0')
    const edit = (at: number, bytes: number[]) => {
      const f = prot.slice()
      f.set(bytes, at)
      return f
    }
    expect(checkProtected(edit(0x78 + 24 + 240 + 36, [0x20, 0, 0, 0x60]))).toContain('not writable')
    expect(checkProtected(edit(0x10a60, [0x00, 0x15, 0x00, 0x40, 0x01]))).toContain('TLS callbacks')
    expect(checkProtected(edit(0x11e00 + 13, [0xa8]))).toContain('not the original code')
    expect(checkProtected(edit(0x11e00 + 26, [0x63]))).toContain('140001481')
    expect(checkProtected(edit(0x11e00 + 3, [0xfa]))).toContain('140001001')
    expect(checkProtected(edit(0x11e00 + 8, [0x00, 0x10]))).toContain('1000h bytes')
    expect(checkProtected(edit(0x78 + 24 + 16, [0x80, 0x14, 0, 0]))).toContain('still the old one')
    expect(checkProtected(edit(0x78 + 24 + 56, [0, 0x80, 1, 0]))).toContain('SizeOfImage')
    expect(checkProtected(edit(0x11e00 + 14, [0x90]))).toContain('30-byte stub')
  })
})

describe('h03 Sample from the wild (dropper64.exe)', () => {
  const exe = new Uint8Array(readFileSync('public/bin/dropper64.exe'))
  const dump = new Uint8Array(readFileSync('tests/fixtures/dropper/dump.bin'))
  const runs = fixture('dropper/runs.txt').split('\n').map((l) => l.trim())
  const body = bodyOf(h03)
  const enc = (s: string) => new TextEncoder().encode(s)
  const rc4 = (key: Uint8Array, data: Uint8Array) => {
    const s = [...Array(256).keys()]
    let j = 0
    for (let i = 0; i < 256; i++) {
      j = (j + s[i] + key[i % key.length]) & 255
      ;[s[i], s[j]] = [s[j], s[i]]
    }
    let i = 0
    j = 0
    return data.map((b) => {
      i = (i + 1) & 255
      j = (j + s[i]) & 255
      ;[s[i], s[j]] = [s[j], s[i]]
      return b ^ s[(s[i] + s[j]) & 255]
    })
  }
  it('prints the tools that ran, and serves the same files', () => {
    for (const f of ['triage.py', 'sample_trace.js', 'sample_config.py', 'blnk_dropper.yar']) {
      expect(body, f).toContain(text(`targets/tools/${f}`))
      expect(text(`public/bin/${f}`)).toBe(text(`targets/tools/${f}`))
    }
    expect(text('public/bin/dump_dis.py')).toBe(text('targets/tools/dump_dis.py'))
  })
  it('quotes only output the proof run really gave', () => {
    const rule = text('targets/tools/blnk_dropper.yar').split('\n').map((l) => l.trim())
    const q = quoted(h03, '').filter((l) => !rule.includes(l))
    expect(q.length).toBeGreaterThan(80)
    for (const l of q) expect(runs.includes(l), l).toBe(true)
  })
  it('describes the file that is served', () => {
    expect(exe.length).toBe(79360)
    expect(runs).toContain(`sha256    ${createHash('sha256').update(exe).digest('hex')}`)
    const dv = new DataView(exe.buffer, exe.byteOffset)
    const pe = dv.getUint32(0x3c, true)
    expect(dv.getUint16(pe + 24 + 68, true)).toBe(2) // windows subsystem
    expect(dv.getUint32(pe + 24 + 112 + 8, true)).toBe(0) // no import directory
    // the config comes out of the file on disk with the key at D200 and the data at D210
    const plain = new TextDecoder().decode(rc4(exe.slice(0xd200, 0xd210), exe.slice(0xd210, 0xd210 + 0x8a)))
    expect(plain.split('\n').filter(Boolean)).toEqual(DROPPER_CONFIG)
    // and it is in the dump in clear, at the address the lea points to; the code there is the RC4 quoted
    expect(new TextDecoder().decode(dump.slice(0x14030, 0x14030 + 0x8a))).toBe(plain)
    expect(Buffer.from(exe).includes(Buffer.from('blinksoft'))).toBe(false)
    expect(hexOf(dump, 0x1182, 7)).toBe('48 8d 0d 77 ce 00 00')
    expect(0x140001189 + 0xce77).toBe(0x14000e000)
    expect(0x1400011cd + 0xce43).toBe(0x14000e010)
    expect(0x1400011d4 + 0x12e5c).toBe(0x140014030)
    expect(hexOf(dump, 0x119c, 8)).toBe('41 83 e1 0f 41 02 14 09') // the YARA rule's key schedule bytes
    expect(Buffer.from(exe).includes(Buffer.from('LENACFG!'))).toBe(true)
    expect(dump.length).toBe(106496)
    // entropy: the packed code near 8, the same code unpacked near 6
    const entropy = (b: Uint8Array) => {
      const c = new Array(256).fill(0)
      for (const x of b) c[x]++
      return -c.filter(Boolean).reduce((a, n) => a + (n / b.length) * Math.log2(n / b.length), 0)
    }
    expect(entropy(exe.slice(0x400, 0x400 + 0xce00))).toBeGreaterThan(7.9)
    const unpacked = entropy(dump.slice(0x1000, 0x1000 + 0xce00))
    expect(unpacked).toBeGreaterThan(5.5)
    expect(unpacked).toBeLessThan(6.5)
  })
  it('lists imports that back the capability claims', () => {
    const k32 = runs.find((l) => l.startsWith('kernel32.dll: '))!.slice(14).split(' ')
    expect(k32.length).toBe(15)
    for (const n of ['CreateMutexA', 'ExpandEnvironmentStringsA', 'CreateFileA', 'ReadFile']) expect(k32).toContain(n)
    for (const n of ['LoadLibraryA', 'GetProcAddress', 'WriteFile', 'CreateProcessA', 'WinExec']) expect(k32).not.toContain(n)
    expect(runs).toContain('imports  ucrtbase.dll: 29')
    expect(runs.filter((l) => l.startsWith('imports  ') && l.includes('.dll')).length).toBe(2) // two DLLs, neither a network one
    expect(answers(h03)).toEqual(['15', '106496', '3', '0', '14000e000', '14000e010', '140014030', '138'])
  })
  it('accepts the decrypted config in the shapes people will save it in', () => {
    const cfg = DROPPER_CONFIG.join('\n') + '\n'
    expect(checkDropperConfig(enc(cfg))).toBeNull()
    expect(checkDropperConfig(enc('key 4f 46 46 42 59 31 9c 27 d0 03 5e a1 77 e2 0b c4\r\n' + cfg.replace(/\n/g, '\r\n')))).toBeNull()
    const utf16 = new Uint8Array(2 + cfg.length * 2)
    utf16.set([0xff, 0xfe])
    for (let i = 0; i < cfg.length; i++) utf16[2 + 2 * i] = cfg.charCodeAt(i)
    expect(checkDropperConfig(utf16)).toBeNull()
    expect(checkDropperConfig(enc(cfg.replace('8443', '443')))).toContain('c2=')
    expect(checkDropperConfig(enc(DROPPER_CONFIG.slice(0, 5).join('\n')))).toContain('sleep=')
    expect(checkDropperConfig(exe.slice(0xd210, 0xd210 + 0x8a))).toContain('noise')
    expect(checkDropperConfig(dump)).toContain('Too big')
  })
})

describe('h04 Find the bug (sprite64.exe)', () => {
  const exe = new Uint8Array(readFileSync('public/bin/sprite64.exe'))
  const hero = new Uint8Array(readFileSync('public/bin/hero.bspr'))
  const fx = (n: string) => new Uint8Array(readFileSync(`tests/fixtures/sprite/${n}`))
  const runs = fixture('sprite/runs.txt').split('\n').map((l) => l.trim())
  const body = bodyOf(h04)
  const sprite = (w: number, h: number, mode: number, pal: string, pixels: number[]) =>
    new Uint8Array([0x42, 0x53, 0x50, 0x52, w & 255, w >> 8, h & 255, h >> 8, mode, pal.length, ...[...pal].map((c) => c.charCodeAt(0)), ...pixels])
  const A = (n: number) => new Array(n).fill(0x41)
  const ADDR = [0xe0, 0x12, 0x00, 0x40, 0x01, 0, 0, 0]
  it('prints the fuzzer that ran, and serves the same file', () => {
    expect(body).toContain(text('targets/tools/sprite_fuzz.py'))
    expect(text('public/bin/sprite_fuzz.py')).toBe(text('targets/tools/sprite_fuzz.py'))
  })
  it('quotes only output the proof run really gave', () => {
    const q = quoted(h04, '').filter((l) => !l.startsWith('14000'))
    expect(q.length).toBeGreaterThan(30)
    for (const l of q) expect(runs.includes(l), l).toBe(true)
  })
  it('has the instructions and addresses it talks about', () => {
    const at = (va: number, n: number) => hexOf(exe, va - 0x140001000 + 0x400, n)
    expect(at(0x140001160, 7)).toBe('0f b7 0d c1 2e 01 00')
    expect(0x140001167 + 0x12ec1).toBe(0x140014028)
    expect(at(0x140001167, 8)).toBe('44 0f b7 05 bb 2e 01 00')
    expect(0x14000116f + 0x12ebb).toBe(0x14001402a)
    expect(at(0x140001172, 3)).toBe('0f af c1')
    expect(at(0x140001175, 3)).toBe('0f b7 d0') // movzx edx, ax: the truncation
    expect(at(0x14000117d, 8)).toBe('81 fa 00 04 00 00 77 3a')
    expect(0x140001185 + 0x3a).toBe(0x1400011bf)
    expect(at(0x140001185, 11)).toBe('0f b6 45 06 31 d2 3c 02 0f 43 c2')
    expect(at(0x140001193, 7)).toBe('48 8d 15 46 cf 00 00')
    expect(0x14000119a + 0xcf46).toBe(0x14000e0e0)
    expect(at(0x14000119e, 7)).toBe('48 89 05 9b 32 01 00')
    expect(0x1400011a5 + 0x1329b).toBe(0x140014440)
    expect(at(0x1400011a5, 11)).toBe('4c 0f af c1 48 8d 0d 8d 2e 01 00')
    expect(0x1400011b0 + 0x12e8d).toBe(0x14001403d)
    expect(0x140014440 - 0x14001403d).toBe(1027)
    expect(at(0x1400010c0, 6)).toBe('ff 15 7a 33 01 00')
    expect(0x1400010c6 + 0x1337a).toBe(0x140014440)
    expect(hexOf(exe, 0xd4e0, 24)).toBe('d0 11 00 40 01 00 00 00 50 12 00 40 01 00 00 00 e0 12 00 40 01 00 00 00')
    const dv = new DataView(exe.buffer, exe.byteOffset)
    expect(dv.getUint16(dv.getUint32(0x3c, true) + 24 + 70, true) & 0x40).toBe(0) // ASLR off
    expect(Buffer.from(exe).includes(Buffer.from('BSPR-TKN'))).toBe(false)
    expect(0x1010 * 0x10).toBe(0x10100)
    expect(answers(h04)).toEqual(['10100', '100', '0', '1027'])
  })
  it('models the loader the way the real program behaved on the same files', () => {
    expect(spriteRun(hero)).toEqual({ pixels: 256, call: '1400011D0' })
    expect(spriteRun(fx('poc.bspr')).call).toBe(SPRITE_DEBUG)
    expect(checkSpritePoc(fx('poc.bspr'))).toBeNull()
    expect(runs).toContain('[dev overlay] 4112x16, asset server token: BSPR-TKN-4471-OFFBY1')
    // the fuzzer's two finds
    expect(spriteRun(fx('crash_C0000094.bspr')).crash).toBe('division by zero')
    const av = fx('crash_C0000005.bspr')
    expect((av[4] | (av[5] << 8)) * (av[6] | (av[7] << 8))).toBe(524544)
    expect(spriteRun(av).pixels).toBeLessThan(1027) // nothing overwritten: it died drawing
    expect(runs).toContain('crash_C0000005.bspr: width 32784, height 16, product 524544, low 16 bits 256')
    // refusals, as run
    expect(spriteRun(sprite(33, 32, 0, ' #@:', A(1056))).refuse).toBe('Sprite too large.')
    expect(spriteRun(sprite(16, 16, 0, '0123456789abcdefg', A(256))).refuse).toBe('Too many colours.')
    expect(spriteRun(new Uint8Array([0x58, ...hero.slice(1)])).refuse).toBe('Not a sprite file.')
    for (const l of ['33 x 32 = 1056 pixels: exit code 1, Sprite too large.', '17 colours: exit code 1, Too many colours.', 'first byte changed: exit code 1, Not a sprite file.']) expect(runs).toContain(l)
    // the proofs that worked in the VM
    expect(checkSpritePoc(sprite(0x1010, 0x10, 0, ' #@:', [...A(1027), 0xe0, 0x12]))).toBeNull() // two bytes are enough
    expect(checkSpritePoc(sprite(0x100, 0x100, 1, '#', [...A(1027), ...ADDR]))).toBeNull()
    // and the three that missed there
    expect(checkSpritePoc(sprite(0x1010, 0x10, 0, ' #@:', [...A(1024), ...ADDR]))).toContain('would call 140 and crash')
    expect(checkSpritePoc(sprite(0x1010, 0x10, 0, ' #@:', A(1035)))).toContain('would call 4141414141414141')
    expect(checkSpritePoc(sprite(0x20, 0x20, 1, ' #@:', [...A(1027), ...ADDR]))).toContain('Nothing after the pixel buffer')
    expect(runs.filter((l) => l.endsWith('C0000005, no overlay')).length).toBe(2)
    // the hint's one-liner
    expect(checkSpritePoc(sprite(0x1010, 0x10, 0, '#', [...A(1027), ...ADDR]))).toBeNull()
    expect(checkSpritePoc(sprite(0x1010, 0x10, 0, '', [...A(1027), 0x41]))).toContain('other bug')
    expect(checkSpritePoc(sprite(0x1010, 0x10, 0, '#', [...A(1027), ...ADDR, ...A(40)]))).toContain('past the pointer')
    expect(checkSpritePoc(hero)).toContain('draws it')
  })
})
