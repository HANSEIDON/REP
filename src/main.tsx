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

// 입력 칸 터치/포커스 시 커서를 텍스트 맨 끝으로 이동 (수정 편의성)
if (typeof document !== 'undefined') {
  document.addEventListener('focusin', (e) => {
    const el = e.target
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      const len = el.value.length
      window.setTimeout(() => {
        try {
          el.setSelectionRange(len, len)
        } catch {
          /* number 등 selection 미지원 타입 무시 */
        }
      }, 0)
    }
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
