import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './design/fonts.css'
import './index.css'
import { applyStoredTheme } from './data/theme'
import App from './app/App'

void applyStoredTheme()

if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  if (navigator.serviceWorker.controller) {
    let refreshing = false
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return
      refreshing = true
      window.location.reload()
    })
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && navigator.onLine) {
      void navigator.serviceWorker.getRegistration().then((reg) => reg?.update())
    }
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
