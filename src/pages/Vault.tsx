import { Link } from 'react-router-dom'
import { Download } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ALL, unlocked } from '@/content/acts'
import vault from '@/content/vault.json'
import { binHref } from '@/lib/bin'
import { ZIP_PASSWORD } from '@/lib/pack'
import { useProgress } from '@/lib/store'

/** files that belong to another target's mission rather than having their own */
const EXTRA: Record<string, string> = {
  'loader64.exe': 'The crew’s loader, used in the run-time patching missions',
  'lena38.dll': 'Part of starfield64.exe',
  'fpdump64.exe': 'The crew’s fingerprint dump, used with anchor64.exe',
  'reg64.dll': 'Part of vconv64.exe',
}

export default function Vault() {
  const p = useProgress()
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">The Vault</h1>
        <p className="mt-1 max-w-5xl text-sm leading-relaxed text-muted-foreground">
          Every practice program of the academy. All of them were written for it, and the source is in the repository. They are 64-bit Windows
          programs and they are not signed, so Windows asks once whether you are sure. The packed and protected ones can make antivirus programs
          nervous, because malware uses packers too: keep them in a folder of their own. Each one comes as a zip with the password{' '}
          <span className="font-mono text-foreground">{ZIP_PASSWORD}</span>.
        </p>
        <p className="mt-2 hidden max-w-5xl rounded-lg border border-primary/40 px-3 py-2 text-sm pointer-coarse:block">
          On a phone or a tablet? These files need a Windows PC. Boot camp and every Act 1 mission can be finished right in the page, no download needed.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-2">
        {vault.map((f) => {
          const used = ALL.filter((m) => m.binary === f.file || m.extras?.includes(f.file))
          return (
            <div key={f.file} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border px-3 py-2.5">
              <span className="w-44 font-mono text-sm font-medium">{f.file}</span>
              <div className="min-w-56 flex-1 text-sm text-muted-foreground">
                {used.length ? (
                  <span className="flex flex-wrap gap-1.5">
                    {used.map((m) =>
                      unlocked(m.id, p.done) ? (
                        <Link key={m.id} to={`/m/${m.id}`}>
                          <Badge variant="secondary" className="h-auto whitespace-normal hover:bg-accent">
                            {m.title}
                          </Badge>
                        </Link>
                      ) : (
                        <Badge key={m.id} variant="outline" className="h-auto whitespace-normal">
                          {m.title}
                        </Badge>
                      ),
                    )}
                  </span>
                ) : (
                  (EXTRA[f.file] ?? 'For a mission still on the drawing board')
                )}
              </div>
              <span className="hidden font-mono text-xs text-muted-foreground md:block" title={`SHA-256: ${f.sha256}`}>
                {(f.size / 1024).toFixed(0)} KB · {f.sha256.slice(0, 12)}…
              </span>
              <Button variant="outline" size="sm" asChild>
                <a href={binHref(f.file)} download>
                  <Download /> Download
                </a>
              </Button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
