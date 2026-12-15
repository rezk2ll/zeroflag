import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Settings2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Switch } from '@/components/ui/switch'
import { Toaster } from '@/components/ui/sonner'
import { applyLook } from '@/lib/look'
import { MusicMenu, MusicSwitch } from '@/components/MusicMenu'
import { applyMusic } from '@/lib/music'
import { ARTIST } from '@/lib/tracks'
import { NAV, keysOn, navTarget } from '@/lib/navkeys'
import { ACTS } from '@/content/acts'
import { track } from '@/lib/stats'
import { titleFor } from '@/lib/titles'
import { actions, backup, localDay, rankOf, readBackup, useProgress, type Progress, type Settings } from '@/lib/store'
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

function ProgressFile() {
  const p = useProgress()
  const pick = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<Progress | null>(null)
  const [bad, setBad] = useState(false)

  const save = () => {
    const url = URL.createObjectURL(new Blob([backup(p)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `zeroflag-${p.handle || 'progress'}-${localDay(new Date())}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const load = async (f: File | undefined) => {
    if (!f) return
    const read = readBackup(await f.text())
    setPending(read)
    setBad(!read)
  }

  return (
    <div className="space-y-2 py-3">
      <span className="block text-sm font-medium">Your progress</span>
      <span className="block text-sm text-muted-foreground">It lives in this browser only. Save it to a file to keep it, or to carry it to another browser.</span>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={save}>
          Save to file
        </Button>
        <Button variant="outline" size="sm" onClick={() => pick.current?.click()}>
          Load from file
        </Button>
        <input
          ref={pick}
          type="file"
          accept=".json,application/json"
          className="hidden"
          aria-label="Progress file"
          onChange={(e) => {
            void load(e.target.files?.[0])
            e.target.value = ''
          }}
        />
      </div>
      {bad && <p className="text-sm text-destructive">That file is not a ZeroFlag progress file. Nothing changed.</p>}
      {pending && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span>
            Replace your progress with {pending.handle || 'this file'}: {Object.keys(pending.done).length} released, {pending.xp} XP?
          </span>
          <Button
            size="sm"
            onClick={() => {
              actions.restore(pending)
              setPending(null)
            }}
          >
            Yes, load it
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setPending(null)}>
            Cancel
          </Button>
        </div>
      )}
    </div>
  )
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
    document.title = titleFor(pathname, ACTS)
    track()
  }, [pathname])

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
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-2 px-2 sm:gap-6 sm:px-6">
          <Link to="/" aria-label="ZeroFlag, missions" className="font-display text-2xl leading-none tracking-widest text-primary sm:text-3xl">
            ZF
          </Link>
          {!p.settings.focus && (
            <nav className="flex items-center gap-2.5 text-sm sm:gap-5">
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
          <div className="ml-auto flex items-center gap-1 text-sm sm:gap-3">
            <div className="hidden items-center gap-2 text-muted-foreground lg:flex" title={rank.next ? `Next rank: ${rank.next.name} at ${rank.next.xp} XP` : undefined}>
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
            <Button variant="ghost" size="icon" className="hidden sm:inline-flex" asChild>
              <a href="https://github.com/rezk2ll/zeroflag" target="_blank" rel="noreferrer" aria-label="Source on GitHub" title="Source on GitHub">
                <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                  <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
                </svg>
              </a>
            </Button>
            <MusicMenu />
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
                      <span className="block text-sm text-muted-foreground">Chip tunes by {ARTIST}, who gave them to the public domain. Tracks and volume are in the speaker menu.</span>
                    </span>
                    <MusicSwitch className="mt-1" />
                  </div>
                  <ProgressFile />
                  <div className="flex items-center justify-between gap-4 pt-3">
                    <span className="text-sm text-muted-foreground">Start over from zero.</span>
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
