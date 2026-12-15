import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { SITE, shareLinks, shareText } from '@/lib/share'
import { track } from '@/lib/stats'

export function ActShare({ act, handle }: { act: { no: number; title: string }; handle: string }) {
  const text = shareText(act)
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    await navigator.clipboard.writeText(`${text} ${SITE}`)
    setCopied(true)
    track('share', { act: act.no, to: 'copy' })
  }
  return (
    <section aria-label="Share" className="space-y-3 border-[3px] border-double border-primary p-5 text-left">
      <p className="text-muted-foreground">─── ACT {act.no} CLEARED ───</p>
      <p className="font-display text-3xl leading-none text-heading">
        {handle} cracked act {act.no}: {act.title.toLowerCase()}
      </p>
      <p className="text-sm text-muted-foreground">Tell someone who would like it. That is how the crew grows.</p>
      <div className="flex flex-wrap gap-2">
        {shareLinks(text).map((l) => (
          <Button key={l.to} variant="outline" size="sm" asChild>
            <a href={l.href} target="_blank" rel="noreferrer" onClick={() => track('share', { act: act.no, to: l.to })}>
              {l.label}
            </a>
          </Button>
        ))}
        <Button variant="outline" size="sm" onClick={() => void copy()}>
          {copied ? 'Copied' : 'Copy text'}
        </Button>
      </div>
    </section>
  )
}
