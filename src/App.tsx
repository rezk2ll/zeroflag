import { HashRouter, Route, Routes, useParams } from 'react-router-dom'
import { AppShell } from '@/components/AppShell'
import About from '@/pages/About'
import Home from '@/pages/Home'
import Lab from '@/pages/Lab'
import Mission from '@/pages/Mission'
import Vault from '@/pages/Vault'

/** a fresh Mission per id, so nothing leaks from one mission into the next */
function MissionRoute() {
  const { id } = useParams()
  return <Mission key={id} />
}

export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<Home />} />
          <Route path="/m/:id" element={<MissionRoute />} />
          <Route path="/vault" element={<Vault />} />
          <Route path="/lab" element={<Lab />} />
          <Route path="/about" element={<About />} />
        </Route>
      </Routes>
    </HashRouter>
  )
}
