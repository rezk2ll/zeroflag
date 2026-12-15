import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

const RULES = [
  {
    t: 'Who is who',
    b: 'kestrel runs OFFBY1 and picks the targets. mov_eax reads code faster than you read this and explains it once. patchwork tests every release on a clean box before it leaves the channel. You are the new one.',
  },
  {
    t: 'Every target is ours',
    b: 'Every exe in the Vault was coded by the crew for this, and the source of each one is in the repo. Rip them apart, patch them, keygen them, post your solutions, write your own tutorials about them.',
  },
  {
    t: 'Nothing ships untested',
    b: 'Every address, byte, serial and command in a mission was run against the real exe before it went in, and a test pins it. If a mission tells you RAX holds a value, somebody stopped a debugger there and read it.',
  },
  {
    t: 'Your box, not your browser',
    b: 'The debugger in the page is for boot camp and for rehearsing. From Act 1 on, a mission is meant to be finished on your own machine with the real tools (x64dbg, Ghidra, your own scripts). No Windows PC yet? The first missions of Act 1 also count a crack done in the page.',
  },
  {
    t: 'A release is a release',
    b: 'A patch has to survive a clean run. A keygen has to work for any name, not for the one you fished. Hints cost nothing, use them. Skipping the hand-in gets you nowhere, the next mission assumes you did it.',
  },
  {
    t: 'The modern stuff',
    b: 'The last acts take apart how current protections work: code virtualisation, obfuscating compilers, public-key licences, anti-tamper, hardware binding. You train on protectors the crew wrote on the same ideas as VMProtect, Themida and Denuvo, small enough to finish in an evening.',
  },
  {
    t: 'Counted, not watched',
    b: 'Your progress stays in your browser. The site counts visits, and which mission steps people reach, on our own server: no cookie, no account, no ad network. Turn on Do Not Track and even that stops.',
  },
  {
    t: 'Respect',
    b: "Learning by cracking small targets, one trick per lesson, is how Lena151 taught a generation in 2006. This is the same road, rebuilt for 64-bit code, decompilers and today's protections. Greetz to everyone who ever wrote a crackme and a tutorial for it.",
  },
]

export default function About() {
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Crew rules</h1>
      {RULES.map((r) => (
        <Card key={r.t}>
          <CardHeader>
            <CardTitle className="text-base">{r.t}</CardTitle>
          </CardHeader>
          <CardContent className="text-sm leading-relaxed text-muted-foreground">{r.b}</CardContent>
        </Card>
      ))}
    </div>
  )
}
