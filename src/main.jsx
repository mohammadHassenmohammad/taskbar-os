import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './styles/design-system.css'
import App from './App.jsx'

// Auto-recover once when a freshly deployed PWA invalidates a cached lazy chunk hash
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault()
  const key = 'taskbar_chunk_reload_ts'
  const last = Number(sessionStorage.getItem(key) || 0)
  if (Date.now() - last > 15000) {
    sessionStorage.setItem(key, String(Date.now()))
    window.location.reload()
  }
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
