import type { ReactNode } from 'react'
import { Popover } from 'radix-ui'

/** A hint the student opens on purpose, so the page gives nothing away by itself. Written {?like this?} in lesson text. */
export function Reveal({ children }: { children: ReactNode }) {
  return (
    <Popover.Root>
      <Popover.Trigger className="border border-dashed px-1.5 text-[0.9em] text-muted-foreground hover:border-primary hover:text-primary data-[state=open]:border-primary data-[state=open]:text-primary">
        hint
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="top"
          align="start"
          sideOffset={6}
          collisionPadding={12}
          className="pop-in z-50 max-w-[min(28rem,calc(100vw-1.5rem))] border bg-popover p-3 font-mono text-sm leading-relaxed text-popover-foreground shadow-lg outline-none"
        >
          {children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
