import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Settings2, Volume2, VolumeX } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Switch } from '@/components/ui/switch'
import { Toaster } from '@/components/ui/sonner'
import { applyLook } from '@/lib/look'
import { applyMusic } from '@/lib/music'
import { ARTIST, TRACKS, trackOf } from '@/lib/tracks'
import { NAV, keysOn, navTarget } from '@/lib/navkeys'
import { actions, rankOf, savedMusic, useProgress, type Settings } from '@/lib/store'
import { cn } from '@/lib/utils'

function Toggle({ k, label, hint }: { k: keyof Settings; label: string; hint: string }) {
  const p = useProgress()
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 py-2">
      <span>
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-sm text-muted-foreground">{hint}</span>
      </span>
      <Switch checked={p.settings[k]} onCheckedChange={(v) => actions.setting(k, v)} className="mt-1" />
    </label>
  )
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

function Tunes({ className }: { className?: string }) {
  const p = useProgress()
  return (
    <select
      value={trackOf(p.music.track).id}
      onChange={(e) => actions.music({ track: e.target.value })}
      aria-label="Tune"
      className={cn('cursor-pointer rounded border bg-background px-2 py-1 text-sm text-foreground', className)}
    >
      {TRACKS.map((t) => (
        <option key={t.id} value={t.id}>
          {t.name}
        </option>
      ))}
    </select>
  )
}

/** the tune starts inside the click itself: browsers refuse sound that no click or key asked for */
function toggleMusic(on: boolean) {
  actions.music({ on })
  applyMusic({ ...savedMusic(), on }, true)
}

export function AppShell() {
  const p = useProgress()
  const rank = rankOf(p.xp)
  const [confirm, setConfirm] = useState(false)

  const go = useNavigate()
  const { pathname } = useLocation()
  const focus = p.settings.focus
  const keys = keysOn(pathname)

  useEffect(() => applyLook(p.settings), [p.settings])
  useEffect(() => applyMusic(p.music), [p.music])

  useEffect(() => {
    if (focus) return
    const onKey = (e: KeyboardEvent) => {
      const to = navTarget({ key: e.key, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey, target: e.target instanceof HTMLElement ? e.target : null }, pathname)
      if (to) go(to)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [focus, go, pathname])

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-dashed bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4 sm:gap-6 sm:px-6">
          <Link to="/" aria-label="ZeroFlag, missions" className="font-display text-3xl leading-none tracking-widest text-primary">
            ZF
          </Link>
          {!p.settings.focus && (
            <nav className="flex items-center gap-3 text-sm sm:gap-5">
              {NAV.map((n) => (
                <NavLink
                  key={n.to}
                  to={n.to}
                  end={n.to === '/'}
                  aria-keyshortcuts={keys ? n.key.toUpperCase() : undefined}
                  className={({ isActive }) => cn('py-2 hover:text-heading', isActive ? 'text-heading' : 'text-muted-foreground')}
                >
                  {({ isActive }) =>
                    keys ? (
                      <>
                        <span className={cn('hidden sm:inline', isActive ? 'text-primary' : 'text-faint')}>[</span>
                        <span className={isActive ? 'text-primary' : undefined}>{n.label[0]}</span>
                        <span className={cn('hidden sm:inline', isActive ? 'text-primary' : 'text-faint')}>]</span>
                        {n.label.slice(1)}
                      </>
                    ) : (
                      n.label
                    )
                  }
                </NavLink>
              ))}
            </nav>
          )}
          <div className="ml-auto flex items-center gap-3 text-sm">
            <div className="hidden items-center gap-2 text-muted-foreground md:flex" title={rank.next ? `Next rank: ${rank.next.name} at ${rank.next.xp} XP` : undefined}>
              {p.handle && (
                <>
                  <span className="text-heading">{p.handle}</span>
                  <span className="text-faint">│</span>
                </>
              )}
              <span className="text-primary uppercase">{rank.name}</span>
              <span className="text-faint">│</span>
              <span>{String(p.xp).padStart(4, '0')} XP</span>
              {p.streak.count > 0 && !p.settings.focus && (
                <>
                  <span className="text-faint">│</span>
                  <span title="Days in a row with a finished mission">{p.streak.count}d streak</span>
                </>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="icon" aria-label={p.music.on ? 'Music off' : 'Music on'} aria-pressed={p.music.on} title={p.music.on ? 'Music off' : 'Music on'} onClick={() => toggleMusic(!p.music.on)}>
                {p.music.on ? <Volume2 className="text-primary" /> : <VolumeX />}
              </Button>
              {p.music.on && <Tunes className="hidden max-w-48 lg:block" />}
              {p.music.on && <Volume className="hidden w-20 sm:block" />}
            </div>
            <Dialog onOpenChange={() => setConfirm(false)}>
              <DialogTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Settings">
                  <Settings2 />
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Make it yours</DialogTitle>
                  <DialogDescription>These change how the academy looks, never what you learn.</DialogDescription>
                </DialogHeader>
                <div className="divide-y">
                  <Toggle k="focus" label="Focus mode" hint="Hides the menu, the crew chat and the streak. Only the step in front of you stays." />
                  <Toggle k="calm" label="Calm mode" hint="No animations." />
                  <Toggle k="bigText" label="Bigger text" hint="Easier on the eyes." />
                  <Toggle k="light" label="Light mode" hint="Paper instead of a black screen." />
                  <div className="flex items-start justify-between gap-4 py-2">
                    <span>
                      <span className="block text-sm font-medium">Music</span>
                      <span className="block text-sm text-muted-foreground">Chip tunes by {ARTIST}, who gave them to the public domain. From modarchive.org.</span>
                      <span className="mt-3 flex flex-wrap items-center gap-3">
                        <Tunes />
                        <Volume className="w-32" />
                      </span>
                    </span>
                    <Switch checked={p.music.on} onCheckedChange={toggleMusic} aria-label="Music" className="mt-1" />
                  </div>
                  <div className="flex items-center justify-between gap-4 pt-3">
                    <span className="text-sm text-muted-foreground">Progress is saved in this browser only.</span>
                    {confirm ? (
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => {
                          actions.reset()
                          setConfirm(false)
                        }}
                      >
                        Yes, wipe it
                      </Button>
                    ) : (
                      <Button variant="outline" size="sm" onClick={() => setConfirm(true)}>
                        Reset progress
                      </Button>
                    )}
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <Outlet />
      </main>
      <Toaster position="bottom-center" />
    </div>
  )
}
