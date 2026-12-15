import { useState, type ReactNode } from 'react'

/** An explanation the student opens on purpose: work it out first, then check. Written {?like this?} in lesson text. */
export function Reveal({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  if (open) return <span className="pop-in text-foreground">{children}</span>
  return (
    <button type="button" onClick={() => setOpen(true)} className="border border-dashed px-1.5 text-[0.9em] text-muted-foreground hover:border-primary hover:text-primary">
      what does it do?
    </button>
  )
}
