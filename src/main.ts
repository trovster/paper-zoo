import './style.css'
import { Game } from './game/Game.ts'
import { PAPER_IDS } from './game/Papers.ts'
import { ANIMAL_IDS } from './sim/Animals.ts'

declare global {
  interface Window {
    /** Lights the dots on the loading screen, 0 to 1. Both are in index.html. */
    loaded(part: number): void
    failed(text: string): void
  }
}

// iOS home-screen apps under the translucent status bar can lay out one status bar short of the screen, leaving a strip at the
// bottom, and report it inconsistently. A full-screen app is the size of the screen, so when the window is full width, size the
// game from the screen (--app-h) instead of the viewport.
if ((navigator as Navigator & { standalone?: boolean }).standalone) {
  const root = document.documentElement
  root.classList.add('standalone')
  const fit = () => {
    const short = Math.min(screen.width, screen.height), long = Math.max(screen.width, screen.height), w = root.clientWidth
    root.style.setProperty('--app-h', w === short ? `${long}px` : w === long ? `${short}px` : '100%')
  }
  new ResizeObserver(fit).observe(root)
  addEventListener('load', fit)
}

// ?animal=crane and ?paper=graph choose for you, ?stack=20 skips the folding and starts that far along, ?touch shows the hints for touch and
// ?stats the numbers.
const params = new URLSearchParams(location.search), app = document.getElementById('app')!
const pick = <T extends string>(key: string, from: readonly T[]) => from.find(id => id === params.get(key))
const stack = params.has('stack') ? Math.min(500, Math.max(0, Math.floor(Number(params.get('stack')) || 0))) : undefined
try {
  // The newspaper and the signs are drawn with this font, or one like it.
  await Promise.race([document.fonts.load('600 16px Outfit'), new Promise(done => setTimeout(done, 1500))])
  const game = new Game(app, { animal: pick('animal', ANIMAL_IDS), paper: pick('paper', PAPER_IDS), stack, stats: params.has('stats') })
  if (import.meta.env.DEV) Object.assign(window, { game })
  if (import.meta.hot) import.meta.hot.dispose(() => game.dispose())
} catch (error) {
  app.dataset.state = 'failed'
  window.failed('Paper Zoo needs WebGL. Turn on graphics acceleration and reload to play.')
  console.error(error)
}

// Offline: sw.js (emitted by the build) precaches the whole game. Needs https or localhost.
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`)
