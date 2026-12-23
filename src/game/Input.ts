/** Sliding a finger this many pixels before letting go is a change of mind. */
const AWAY = 90

export interface Actions {
  press(): void
  /** Call this inside the event: on an iPhone that's the only time it can vibrate. */
  release(): void
  cancel(): void
  /** Whether something is being pressed, for Escape. */
  pressing(): boolean
  pause(): void
  mute(): void
  photo(): void
  again(): void
}

/** One finger, the mouse or the space bar. */
export class Input {
  private controller = new AbortController()
  private act: Actions
  private held?: { id: number; x: number; y: number }
  private space = false
  constructor(surface: HTMLElement, act: Actions) {
    this.act = act
    const options = { signal: this.controller.signal }, once = { KeyP: act.pause, KeyM: act.mute, KeyC: act.photo, KeyN: act.again } as Record<string, () => void>
    addEventListener('keydown', e => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.code === 'Escape') { if (!e.repeat) { if (act.pressing()) this.drop(); else act.pause() } }
      else if (once[e.code]) { if (!e.repeat) once[e.code]!() }
      // The space bar already works the choices and whichever button has the focus.
      else if (e.code === 'Space' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLButtonElement)) { e.preventDefault(); if (!e.repeat && !this.held) { this.space = true; act.press() } }
    }, options)
    addEventListener('keyup', e => { if (e.code === 'Space' && this.space) { this.space = false; act.release() } }, options)
    surface.addEventListener('pointerdown', e => {
      if (e.button || this.held || this.space) return
      this.held = { id: e.pointerId, x: e.clientX, y: e.clientY }
      try { surface.setPointerCapture(e.pointerId) } catch { /* It has already been lifted. */ }
      act.press()
    }, options)
    surface.addEventListener('pointermove', e => { const { held } = this; if (held?.id === e.pointerId && Math.hypot(e.clientX - held.x, e.clientY - held.y) > AWAY) this.drop() }, options)
    surface.addEventListener('pointerup', e => { if (this.held?.id === e.pointerId) { this.held = undefined; act.release() } }, options)
    surface.addEventListener('pointercancel', e => { if (this.held?.id === e.pointerId) this.drop() }, options)
    addEventListener('blur', () => this.drop(), options)
    surface.addEventListener('contextmenu', e => e.preventDefault(), options)
    // iPad Safari ignores user-scalable=no.
    for (const type of ['gesturestart', 'gesturechange']) document.addEventListener(type, e => e.preventDefault(), { ...options, passive: false })
  }
  /** Lets go without hopping. */
  drop() { this.held = undefined; this.space = false; this.act.cancel() }
  dispose() { this.controller.abort() }
}
