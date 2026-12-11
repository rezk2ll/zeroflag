import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

const RULES = [
  {
    t: 'The crew is a story',
    b: 'OFFBY1, kestrel, mov_eax and patchwork are made up. So are the vendors and their programs. The story is there because a mission with a deadline is more fun than a chapter with a number.',
  },
  {
    t: 'Every target is ours',
    b: 'All programs in the Vault were written for this academy. Take them apart, patch them, keygen them, share your solutions. Nothing here belongs to anyone else.',
  },
  {
    t: 'Outside the academy',
    b: 'The same skills are used every day for malware analysis, vulnerability research, making software work together, modding and preserving old programs. Breaking the protection of software you have no right to break is illegal in most countries. Keep the two apart.',
  },
  {
    t: 'About the modern protections',
    b: 'The last acts cover how current protections work: code virtualisation, hardware-bound licences, integrity checks, the ideas behind products like Denuvo and VMProtect. You practise on our own protectors built on the same ideas, not on the commercial products or on games.',
  },
  {
    t: 'Where this comes from',
    b: "The idea of learning by cracking small targets step by step comes from Lena151's tutorials from 2006. The lessons and programs here are new, and they go on to 64-bit code, decompilers and today's protections.",
  },
]

export default function About() {
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">House rules</h1>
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
