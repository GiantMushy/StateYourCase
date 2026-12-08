import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { initAudio, setSoundEnabled } from './audio'
import { applyDevFixture } from './dev/fixtures'
import { startTour } from './dev/tour'
import { useGame } from './game/store'
import { initNative } from './native'
import { isNative } from './platform'

initNative()
// Sound follows the menu's Sound setting.
setSoundEnabled(useGame.getState().settings.sound)
useGame.subscribe((s) => setSoundEnabled(s.settings.sound))
initAudio(isNative)

// Simulator smoke-test builds (VITE_TOUR=1 npm run build) tour every screen; see dev/tour.ts.
if (import.meta.env.VITE_TOUR) {
  startTour()
  applyDevFixture()
}

if (import.meta.env.DEV) {
  applyDevFixture()
  // Exposed for the Playwright e2e test.
  ;(window as unknown as { __game: typeof useGame }).__game = useGame
  // Offline sound rendering for scripts/sfx-preview.mjs.
  void Promise.all([import('./audio/render'), import('./audio/previews')]).then(([render, previews]) => {
    ;(window as unknown as { __sfx: unknown }).__sfx = { ...render, ...previews }
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
