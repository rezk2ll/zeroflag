# ZeroFlag

Learn reverse engineering from zero to hero, by doing it.

The name: ZF, the Zero flag, is the one bit that decides most "registered or not" checks. The first thing you do here is flip it.

You join a fictional crew and get missions: patch a check, fish a serial, write a keygen, unpack a protector, beat a code VM.
Every target is a program written for this academy, so everything is legal to take apart.

- **In the browser:** a debugger laid out like x64dbg. Boot camp runs on a small trainer CPU; later missions load the real `.exe` into an x64 engine in the page, as a rehearsal.
- **On your PC:** from Act 1 on, the work that counts is done on your own machine, in x64dbg and Ghidra, on programs the app serves. The app checks what you hand in.
- **Easy to stay with:** short steps, one thing on screen, progress saved, focus mode.

Inspired by Lena151's classic tutorials. The lessons and programs here are our own.

## Run it

```
npm install
npm run dev
```

Stack: Vite, React, TypeScript, Tailwind, shadcn/ui.
