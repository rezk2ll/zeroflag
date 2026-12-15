# ZeroFlag

Learn reverse engineering by cracking programs. Play it at [zeroflag.ferjani.dev](https://zeroflag.ferjani.dev).

![ZeroFlag](public/og.png)

59 missions in six acts, from your first patch to code VMs. Boot camp runs in the page; from Act 1 on you work in x64dbg and Ghidra on your own machine, and the page checks what you hand in. Every target is written for the course, and its source is in `targets/`.

## Run it

```
npm install
npm run dev
```

Checks, same as CI: `npm run lint`, `npm test`, `npm run build`.

## Change a mission

Missions live in `src/content/missions/`. After changing a title, brief, binary or status, run `npm run meta`, then `npm test`.

## Change a target

Build with `targets/build.sh` (zig 0.17, Python 3 with `pefile`), copy `targets/bin/*` to `public/bin/`, run `npm run vault`, then `npm test`. Missions quote addresses from these exact builds.

## Credits

- Lena151, whose 2006 tutorials started this road.
- Music by Drozerix, public domain ([credits](public/music/CREDITS.txt)), played with [chiptune3](https://github.com/DrSnuggles/chiptune) and [libopenmpt](https://lib.openmpt.org/).
- x86-64 decoding by [iced-x86](https://github.com/icedland/iced).

## Licence

Code under [MIT](LICENSE). Lessons and targets under [CC BY-NC-SA 4.0](LICENSE-CONTENT).
