import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { applyLook } from './lib/look'
import { savedSettings } from './lib/store'

// before the first paint, so a light-mode page never flashes dark
applyLook(savedSettings())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
