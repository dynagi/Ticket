import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import gsap from 'gsap'
import { BrowserRouter } from 'react-router'
import App from './App'
import { auraStore } from './store/useAuraStore'
import '@fontsource/sora/latin-600.css'
import '@fontsource/sora/latin-700.css'
import '@fontsource/sora/latin-800.css'
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-600.css'
import './index.css'

// Keep camera and UI animations on real time even when a slow GPU drops frames,
// instead of GSAP stretching them out.
gsap.ticker.lagSmoothing(0)

if (import.meta.env.DEV) {
  // Handy for checking state from the browser console while developing.
  ;(window as unknown as { __aura: typeof auraStore }).__aura = auraStore
}

import { AuthProvider } from "./auth/AuthContext";

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
