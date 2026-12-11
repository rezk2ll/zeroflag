# ZeroFlag

Reverse engineering from zero to hero. You learn it by cracking things.

The name: ZF, the Zero flag, is the one bit that decides most "registered or not" checks. The first thing you do here is flip it.

You join the crew OFFBY1 as the new one and get jobs: patch a check, fish a serial, write a keygen, unpack a protector, beat a code VM.
Every target is an exe the crew wrote for this, source included. Every address and serial in a mission was run against the real binary.

- **In the browser:** a debugger laid out like x64dbg. Boot camp runs on a small trainer CPU; later missions load the real `.exe` into an x64 engine in the page, as a rehearsal.
- **On your PC:** from Act 1 on, the work that counts is done on your own machine, in x64dbg and Ghidra, on programs the app serves. The app checks what you hand in.
- **Built for short attention:** small steps, one thing on screen, progress saved, focus mode.

Greetz to Lena151, whose 2006 tutorials are where this road starts. Lessons and targets here are new.

## Run it

```
npm install
npm run dev
```

Stack: Vite, React, TypeScript, Tailwind, shadcn/ui.
