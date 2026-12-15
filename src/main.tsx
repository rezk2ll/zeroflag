import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { applyLook } from './lib/look'
import { savedSettings } from './lib/store'

// before the first paint, so a light-mode page never flashes dark
applyLook(savedSettings())

// links shared before the site had real paths look like /#/m/b01
if (location.hash.startsWith('#/')) history.replaceState(null, '', location.hash.slice(1))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
