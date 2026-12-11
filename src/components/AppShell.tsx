import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { Flame, Settings2, Terminal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Progress } from '@/components/ui/progress'
import { Switch } from '@/components/ui/switch'
import { Toaster } from '@/components/ui/sonner'
import { actions, rankOf, useProgress, type Settings } from '@/lib/store'
import { cn } from '@/lib/utils'

const NAV = [
  { to: '/', label: 'Missions' },
  { to: '/vault', label: 'Vault' },
  { to: '/lab', label: 'Lab' },
  { to: '/about', label: 'Rules' },
]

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

export function AppShell() {
  const p = useProgress()
  const rank = rankOf(p.xp)
  const [confirm, setConfirm] = useState(false)

  useEffect(() => {
    document.documentElement.classList.toggle('calm', p.settings.calm)
    document.documentElement.classList.toggle('big', p.settings.bigText)
  }, [p.settings.calm, p.settings.bigText])

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-2 px-3 sm:gap-4 sm:px-4">
          <Link to="/" className="flex items-center gap-2 font-semibold">
            <Terminal className="size-5 text-primary" />
            <span className="font-mono tracking-tight">
              Zero<span className="text-primary">Flag</span>
            </span>
          </Link>
          {!p.settings.focus && (
            <nav className="flex items-center gap-0.5 sm:gap-1">
              {NAV.map((n) => (
                <NavLink
                  key={n.to}
                  to={n.to}
                  end={n.to === '/'}
                  className={({ isActive }) =>
                    cn('rounded-md px-2 py-1.5 text-sm sm:px-3 text-muted-foreground hover:text-foreground', isActive && 'bg-accent text-foreground')
                  }
                >
                  {n.label}
                </NavLink>
              ))}
            </nav>
          )}
          <div className="ml-auto flex items-center gap-3">
            {p.streak.count > 0 && !p.settings.focus && (
              <span className="hidden items-center gap-1 text-sm text-amber-500 sm:flex" title="Days in a row with a finished mission">
                <Flame className="size-4" />
                {p.streak.count}
              </span>
            )}
            <div className="hidden w-36 sm:block" title={rank.next ? `${p.xp} XP. Next rank: ${rank.next.name} at ${rank.next.xp} XP` : `${p.xp} XP`}>
              <div className="flex justify-between text-xs">
                <span className="font-medium">{rank.name}</span>
                <span className="text-muted-foreground">{p.xp} XP</span>
              </div>
              <Progress value={rank.pct} className="mt-1 h-1.5" />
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
      <main className="mx-auto max-w-5xl px-4 py-8">
        <Outlet />
      </main>
      <Toaster position="bottom-center" />
    </div>
  )
}
