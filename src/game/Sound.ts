import { lerp } from '../sim/Noise.ts'

const KEY = 'paper-zoo:muted'
const LOUD = 1.1
export function readMuted() { try { return localStorage.getItem(KEY) === '1' } catch { return false } }
export function saveMuted(muted: boolean) { try { localStorage.setItem(KEY, muted ? '1' : '0') } catch { /* Storage may be disabled. */ } }

const between = (a: number, b: number) => a + Math.random() * (b - a)
/** A burst of filtered noise: how loud, how long, and the pitch it slides between. */
interface Burst { level: number; long: number; from: number; to?: number; q?: number; after?: number; attack?: number; type?: BiquadFilterType; dry?: boolean }

/** Paper and books, all synthesised and all hushed: it's a library. There are no recordings to download. */
export class Sound {
  readonly ctx: AudioContext
  private master: GainNode
  private dry: GainNode
  private room: ConvolverNode
  private noise: AudioBuffer
  /** The creak while you press, and when its next crackle is due. */
  private creak: { gain: GainNode; filter: BiquadFilterNode; hum: OscillatorNode; low: GainNode }
  private crackle = 0

  /** Create this inside the first press: iOS only lets sound start from a touch. */
  constructor(muted = false) {
    const ctx = this.ctx = new AudioContext()
    this.master = ctx.createGain(); this.master.gain.value = muted ? 0 : LOUD
    const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -10; limit.ratio.value = 6
    this.master.connect(limit).connect(ctx.destination)
    this.dry = ctx.createGain(); this.dry.connect(this.master)
    this.noise = this.makeNoise()
    // Books soak up most of the echo.
    this.room = ctx.createConvolver(); this.room.buffer = this.echo(0.5)
    const wet = ctx.createGain(); wet.gain.value = 0.2
    this.room.connect(wet).connect(this.master)
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain(), hum = ctx.createOscillator(), low = ctx.createGain()
    source.buffer = this.noise; source.loop = true; filter.type = 'bandpass'; filter.Q.value = 5; gain.gain.value = low.gain.value = 0
    hum.type = 'triangle'; hum.frequency.value = 90
    source.connect(filter).connect(gain).connect(this.dry); hum.connect(low).connect(this.dry); source.start(); hum.start()
    this.creak = { gain, filter, hum, low }
  }

  private makeNoise() {
    const { ctx } = this, buffer = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate), data = buffer.getChannelData(0)
    // Between white and pink: papery, without the hiss.
    let last = 0
    for (let i = 0; i < data.length; i++) { const w = Math.random() * 2 - 1; last = last * 0.86 + w * 0.32; data[i] = last * 0.75 + w * 0.12 }
    const fade = Math.floor(ctx.sampleRate / 4)
    for (let i = 0; i < fade; i++) data[data.length - fade + i] = lerp(data[data.length - fade + i]!, data[i]!, i / fade)
    return buffer
  }
  private echo(long: number) {
    const { ctx } = this, rate = ctx.sampleRate, buffer = ctx.createBuffer(2, Math.floor(rate * long), rate)
    for (let side = 0; side < 2; side++) {
      const data = buffer.getChannelData(side)
      let dull = 0
      for (let i = 0; i < data.length; i++) {
        const t = i / rate / long, soft = Math.exp(-t * 2.8)
        dull += ((Math.random() * 2 - 1) - dull) * (0.12 + 0.6 * soft) // The far end of an echo is duller.
        data[i] = dull * Math.exp(-t * 6.4) * Math.min(1, i / rate / 0.006) * 0.5
      }
      for (const [at, level] of [[0.021, 0.5], [0.037, 0.4], [0.058, 0.35], [0.094, 0.25]] as const) data[Math.floor((at * 0.75 + side * 0.003) * rate)]! += level
    }
    return buffer
  }

  private burst({ level, long, from, to = from, q = 0.8, after = 0, attack = 0.008, type = 'bandpass', dry }: Burst) {
    const { ctx } = this, t = ctx.currentTime + after, source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain()
    source.buffer = this.noise; filter.type = type; filter.Q.value = q
    filter.frequency.setValueAtTime(from, t); filter.frequency.exponentialRampToValueAtTime(to, t + long)
    gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(level, t + attack); gain.gain.exponentialRampToValueAtTime(0.0008, t + long)
    source.connect(filter).connect(gain); gain.connect(this.dry)
    if (!dry) gain.connect(this.room)
    source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect() }
    source.start(t, Math.random() * 3); source.stop(t + long + 0.02)
  }
  private tone(from: number, to: number, long: number, level: number, after = 0, type: OscillatorType = 'sine') {
    const { ctx } = this, t = ctx.currentTime + after, osc = ctx.createOscillator(), gain = ctx.createGain()
    osc.type = type; osc.frequency.setValueAtTime(from, t); osc.frequency.exponentialRampToValueAtTime(to, t + long)
    gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(level, t + 0.006); gain.gain.exponentialRampToValueAtTime(0.0008, t + long)
    osc.connect(gain); gain.connect(this.dry); gain.connect(this.room)
    osc.onended = () => { osc.disconnect(); gain.disconnect() }
    osc.start(t); osc.stop(t + long + 0.02)
  }
  /** Lots of tiny crackles. */
  private rustle(count: number, over: number, level: number, dry = true) {
    for (let i = 0; i < count; i++) this.burst({ level: level * between(0.3, 1), long: between(0.015, 0.06), from: between(1800, 6500), q: 1.6, after: Math.random() * over, attack: 0.002, dry })
  }

  setMuted(muted: boolean) { this.master.gain.setTargetAtTime(muted ? 0 : LOUD, this.ctx.currentTime, 0.05) }
  /** Stops the clock too, so nothing piles up while the tab is hidden or the game is paused. */
  setActive(active: boolean) { void (active ? this.ctx.resume() : this.ctx.suspend()).catch(() => {}) }

  /** A choice, or a button. */
  tap() { this.rustle(3, 0.05, 0.16) }
  /** A sheet folding itself, over some seconds. */
  fold(long: number) {
    this.rustle(Math.round(long * 26), long * 0.8, 0.2)
    for (const [after, level] of [[0.05, 0.12], [0.42, 0.2], [0.78, 0.16]] as const) this.burst({ level, long: 0.34, from: 900, to: 2600, q: 0.7, after: after * long, attack: 0.12, dry: true })
  }
  /** A fresh sheet. */
  turnOver() { this.rustle(16, 0.45, 0.16); this.burst({ level: 0.16, long: 0.5, from: 500, to: 1300, q: 0.7, attack: 0.2, dry: true }) }
  /** Every frame. The creak rises with the press, 0 to 1, so you can hear how far it will go. */
  press(k: number | undefined) {
    const { ctx: { currentTime: t }, creak: { gain, filter, hum, low } } = this, on = k !== undefined, p = k ?? 0
    gain.gain.setTargetAtTime(on ? 0.05 + 0.11 * p : 0, t, on ? 0.03 : 0.012); low.gain.setTargetAtTime(on ? 0.012 + 0.03 * p : 0, t, on ? 0.03 : 0.012)
    if (!on) return
    filter.frequency.setTargetAtTime(420 * 5 ** p, t, 0.02); hum.frequency.setTargetAtTime(92 * 2.6 ** p, t, 0.02)
    if (t < this.crackle) return
    this.crackle = t + between(0.03, 0.12) * (1.2 - 0.7 * p)
    this.burst({ level: 0.1 + 0.16 * p, long: between(0.012, 0.035), from: between(1100, 1900) * (1 + 1.6 * p), q: 2, attack: 0.002, dry: true })
  }
  /** Letting go: a snap, and paper in the air. `k` is how hard it was pressed. */
  hop(k: number) {
    this.burst({ level: 0.5, long: 0.05, from: 2600, to: 1100, q: 0.8, attack: 0.001 }); this.tone(150 + 70 * k, 420 + 260 * k, 0.12, 0.13, 0, 'triangle')
    this.burst({ level: 0.1 + 0.08 * k, long: 0.22 + 0.16 * k, from: 700, to: 2100, q: 0.7, attack: 0.05 }); this.rustle(4, 0.08, 0.16)
  }
  /** A papery pat on the cover of a book, which rises a little as the row goes on. */
  land(row: number) {
    const f = 196 * 2 ** ([0, 2, 4, 7, 9][(row - 1) % 5]! / 12 + Math.min(2, Math.floor((row - 1) / 5)))
    this.burst({ level: 0.42, long: 0.07, from: 900, to: 380, q: 0.8, attack: 0.001 }); this.burst({ level: 0.16, long: 0.05, from: 2600, to: 1500, q: 1, attack: 0.001 })
    this.tone(120, 74, 0.09, 0.2); this.tone(f * 2, f * 2, 0.32, 0.055, 0.01); this.rustle(3, 0.06, 0.12)
  }
  /** The date stamp: down, and up again. */
  stamp() { this.burst({ level: 0.5, long: 0.05, from: 420, to: 170, q: 0.9, attack: 0.001, after: 0.09 }); this.tone(170, 82, 0.1, 0.32, 0.09); this.burst({ level: 0.16, long: 0.03, from: 2400, q: 2.5, attack: 0.001, after: 0.2 }) }
  /** Claws, or toes, on the edge. */
  scrabble() { for (let i = 0; i < 5; i++) this.burst({ level: 0.22, long: 0.03, from: between(2400, 3800), q: 2.4, after: i * 0.035, attack: 0.001, dry: true }) }
  /** Against the side of a stack. */
  bump(strength: number) { this.burst({ level: 0.3 * strength + 0.08, long: 0.06, from: 700, to: 300, q: 0.9, attack: 0.002 }); this.rustle(6, 0.12, 0.2) }
  /** Down on the table, and somebody noticed. */
  floor() { this.burst({ level: 0.26, long: 0.09, from: 1100, to: 500, q: 0.7, attack: 0.002 }); this.rustle(8, 0.2, 0.2) }
  shush() { this.burst({ level: 0.13, long: 0.75, from: 3600, to: 4300, q: 0.9, after: 0.28, attack: 0.1, type: 'bandpass' }) }
  /** A stack of books put down on the table, further along. */
  thud() { this.burst({ level: 0.13, long: 0.08, from: 330, to: 160, q: 0.8, attack: 0.002 }); this.tone(88, 58, 0.09, 0.09) }
  /** Your best yet. */
  cheer() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 0.42, 0.06, 0.12 + i * 0.075)) }
  dispose() { void this.ctx.close() }
}
