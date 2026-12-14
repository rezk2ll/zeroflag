// The music control in the header: one button that opens a menu with play/pause, next, previous, volume and the tracks.
import { Pause, Play, SkipBack, SkipForward, Volume2, VolumeX } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Switch } from '@/components/ui/switch'
import { applyMusic } from '@/lib/music'
import { actions, savedMusic, useProgress } from '@/lib/store'
import { ARTIST, TRACKS, neighbour, trackOf } from '@/lib/tracks'
import { cn } from '@/lib/utils'

/** Every change is applied inside the click itself: browsers refuse sound that no click or key asked for. */
function change(next: Partial<ReturnType<typeof savedMusic>>) {
  actions.music(next)
  applyMusic(savedMusic(), true)
}

/** the on/off switch for the settings dialog */
export function MusicSwitch({ className }: { className?: string }) {
  const p = useProgress()
  return <Switch checked={p.music.on} onCheckedChange={(on) => change({ on })} aria-label="Music" className={className} />
}

function Volume({ className }: { className?: string }) {
  const p = useProgress()
  return (
    <input
      type="range"
      min={0}
      max={100}
      step={5}
      value={p.music.volume}
      onChange={(e) => actions.music({ volume: Number(e.target.value) })}
      aria-label="Music volume"
      title={`Volume ${p.music.volume}%`}
      className={cn('h-1 cursor-pointer accent-primary', className)}
    />
  )
}

export function MusicMenu() {
  const p = useProgress()
  const { on } = p.music
  const now = trackOf(p.music.track)
  const stay = (e: Event) => e.preventDefault() // the menu stays open: these get pressed more than once
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Music" title={on ? `Playing: ${now.name}` : 'Music'}>
          {on ? <Volume2 className="text-primary" /> : <VolumeX />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel>
          {on ? 'playing' : 'paused'} · <span className="text-heading normal-case">{now.name}</span>
        </DropdownMenuLabel>
        <DropdownMenuItem onSelect={(e) => (stay(e), change({ on: !on }))}>
          {on ? <Pause /> : <Play />}
          {on ? 'Pause' : 'Play'}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={(e) => (stay(e), change({ track: neighbour(now.id, 1).id }))}>
          <SkipForward />
          Next
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={(e) => (stay(e), change({ track: neighbour(now.id, -1).id }))}>
          <SkipBack />
          Previous
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {/* not a menu item: the arrow keys belong to the slider here, not to the menu */}
        <div className="flex items-center gap-3 px-2 py-1.5" onKeyDown={(e) => e.stopPropagation()}>
          <span className="text-xs text-muted-foreground uppercase">volume</span>
          <Volume className="min-w-0 flex-1" />
          <span className="w-9 text-right text-xs text-muted-foreground tabular-nums">{p.music.volume}%</span>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>tracks · {ARTIST}</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={now.id} onValueChange={(track) => change({ track })}>
          {TRACKS.map((t) => (
            <DropdownMenuRadioItem key={t.id} value={t.id} onSelect={stay}>
              {t.name}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
