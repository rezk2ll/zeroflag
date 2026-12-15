# ZeroFlag

Reverse engineering from zero to hero. You learn it by cracking things.

Play it at [zeroflag.ferjani.dev](https://zeroflag.ferjani.dev). It's free, there's no account, and your progress stays in your browser.

![ZeroFlag](public/og.png)

The name comes from ZF, the Zero flag: the one bit that decides most "registered or not" checks. The first thing you do here is flip it.

You join OFFBY1, a crew from the story, as its newest member, and the crew gives you jobs: patch a check, fish a serial, write a keygen, unpack a protector, beat a code VM. Every target is a Windows program written for the course, and its source is in this repo. Every address and serial a mission quotes was checked against the real binary, and a test keeps it that way.

## The road

59 missions in six acts:

- Act 0, Boot camp: bytes, registers, jumps and your first patch, in a debugger that runs on the page.
- Act 1, The classic era: x64dbg, patches, keyfiles, keygens, nags, code caves.
- Act 2, Shells and tricks: unpacking, rebuilding imports, anti-debug, self-modifying code, nanomites.
- Act 3, The decompiler changes everything: Ghidra, scripting, hooking, emulation, solvers.
- Act 4, Modern protections: public-key licences, white-box tables, obfuscation, code VMs, anti-tamper, machine binding.
- Act 5, Hero: the capstones.

Lena151's 2006 tutorials are where this road starts. The lessons here are new, and the targets are 64-bit.

## How a mission works

Boot camp runs on a small trainer CPU in the page. From Act 1 on, the real work happens on your own machine, and the page checks what you bring back.

```mermaid
flowchart LR
  A[Read the brief] --> B[Rehearse in the page<br/>x64 engine on the real exe]
  B --> C[Do the job on your PC<br/>x64dbg, Ghidra, your scripts]
  C --> D[Hand in<br/>serial, patched file, findings]
  D --> E[The page checks it<br/>and releases the mission]
```

Missions are short steps with one thing on screen at a time. There's a focus mode that trims them further.

## Run it locally

You need Node 24.

```
npm install
npm run dev
```

The dev server runs on http://127.0.0.1:5199. `npm install` also prepares two vendored pieces: a browser build of the iced-x86 decoder (`scripts/iced-web.mjs`) and the music player's worklet files (`scripts/music-player.mjs`).

Before you push, run the same checks as CI:

```
npm run lint
npm test
npm run build
```

## Where things live

- `src/content/missions/`: one file per mission or group of missions, with the texts, steps and hints. `src/content/curriculum.ts` puts them in order.
- `src/lib/checks.ts`: what each hand-in is checked against (serials, patched files, keys).
- `src/lib/sim.ts` is the boot camp trainer CPU. `src/lib/emu64.ts` is the x64 engine that runs real targets in the page.
- `targets/`: the source of every practice program, plus the packers and protectors that wrap some of them. See [targets/README.md](targets/README.md).
- `tests/`: every playable mission must be solvable the way its text says, against the real binaries.

## Changing a mission

1. Edit the mission in `src/content/missions/`.
2. If you changed a title, brief, binary or status, run `npm run meta` to regenerate `src/content/meta.json`. CI fails when it's stale.
3. Run `npm test`.

## Changing a target

Targets are built with zig 0.17 and Python 3 (with `pefile`), from `targets/build.sh`. Missions quote addresses from these exact builds, so rebuild only when you're ready to re-check the missions.

1. Run `targets/build.sh`.
2. Copy `targets/bin/*` to `public/bin/`.
3. Run `npm run vault` to refresh the file list and hashes in `src/content/vault.json`.
4. Run `npm test`.

The targets are unsigned 64-bit Windows programs, and the packed ones can make antivirus nervous. Keep them in a folder of their own.

## Deploy

Every push to `main` that passes CI is published to [zeroflag.ferjani.dev](https://zeroflag.ferjani.dev). CI builds the site and pushes `dist/` to the `deploy` branch, and the server pulls that branch.

## Credits

- Lena151, whose 2006 tutorials started this road.
- Music by Drozerix, released into the public domain. See [public/music/CREDITS.txt](public/music/CREDITS.txt).
- The player is [chiptune3](https://github.com/DrSnuggles/chiptune) (MIT), which wraps [libopenmpt](https://lib.openmpt.org/) (BSD 3-clause).
- x86-64 decoding by [iced-x86](https://github.com/icedland/iced) (MIT).
