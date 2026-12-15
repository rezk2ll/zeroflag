import { Component, Suspense, lazy, type ReactNode } from 'react'
import { BrowserRouter, Route, Routes, useParams } from 'react-router-dom'
import { AppShell } from '@/components/AppShell'
import About from '@/pages/About'
import Home from '@/pages/Home'
import Lab from '@/pages/Lab'
import NotFound from '@/pages/NotFound'
import Vault from '@/pages/Vault'

// the mission texts and their checks are most of the code: load them with the first mission, not with the home page
const Mission = lazy(() => import('@/pages/Mission'))

// a tab left open across a deploy asks for a chunk that no longer exists
class LoadFailed extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="mx-auto max-w-3xl text-sm text-muted-foreground">
        The mission did not load.{' '}
        <button className="underline" onClick={() => window.location.reload()}>
          Reload the page
        </button>
      </div>
    )
  }
}

/** a fresh Mission per id, so nothing leaks from one mission into the next */
function MissionRoute() {
  const { id } = useParams()
  return (
    <LoadFailed key={id}>
      <Suspense fallback={<div className="mx-auto max-w-3xl text-sm text-muted-foreground">Loading the mission…</div>}>
        <Mission key={id} />
      </Suspense>
    </LoadFailed>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<Home />} />
          <Route path="/m/:id" element={<MissionRoute />} />
          <Route path="/vault" element={<Vault />} />
          <Route path="/lab" element={<Lab />} />
          <Route path="/about" element={<About />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
