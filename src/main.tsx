import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import gsap from 'gsap'
import { BrowserRouter } from 'react-router'
import App from './App'
import { auraStore } from './store/useAuraStore'
import './index.css'

// Keep camera and UI animations on real time even when a slow GPU drops frames,
// instead of GSAP stretching them out.
gsap.ticker.lagSmoothing(0)

if (import.meta.env.DEV) {
  // Handy for checking state from the browser console while developing.
  ;(window as unknown as { __aura: typeof auraStore }).__aura = auraStore
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
