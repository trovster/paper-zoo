import type { Animal } from './Animals.ts'
import { G, along, arc, reach } from './Hop.ts'
import type { Arc } from './Hop.ts'
import { clamp } from './Noise.ts'
import { EACH, next, on, start } from './Stacks.ts'
import type { Stack } from './Stacks.ts'

export const STEP = 1 / 60
/** This close to the middle, in metres, gets the date stamp. */
export const NEAT = 0.02
/** Stacks waiting ahead of you, and left behind you. */
export const AHEAD = 3
const BEHIND = 2
/** Seconds lying on the table after a miss, and hopping back up. */
const LIE = 0.42
const BACK = 0.44
/** Room around the animal, in metres, for bumping into the side of a stack, and how close to the edge it stands. */
const BODY = 0.022
const TOES = 0.008

export type Happening = 'press' | 'full' | 'cancel' | 'hop' | 'land' | 'neat' | 'edge' | 'skip' | 'same' | 'part' | 'best' | 'short' | 'long' | 'bump' | 'floor' | 'back' | 'ready'
/** ready: on a stack. pressed: crouching. hopping: in the air. falling, lying and returning: it missed. */
export type Phase = 'ready' | 'pressed' | 'hopping' | 'falling' | 'lying' | 'returning'
export interface Spot { x: number; y: number; z: number }

export class Play {
  readonly animal: Animal
  phase: Phase = 'ready'
  /** Seconds since that began, and since it was last pressed or let go. */
  since = 0
  /** Seconds you've pressed for. */
  held = 0
  /** Where its feet are, and were one step ago. */
  at: Spot = { x: 0, y: 0, z: 0 }
  was: Spot = { x: 0, y: 0, z: 0 }
  /** How far it still has to skid after landing. It's for the drawing: `at` is already where it stops. */
  skid = { x: 0, z: 0 }
  /** The stacks, in order. `here` is the one it's on, or was on. */
  stacks: Stack[] = []
  here: Stack
  /** Stacks landed on in a row, and the most ever. */
  row = 0
  best: number
  hop?: Arc
  private from: Spot = { x: 0, y: 0, z: 0 }
  private way = { x: 1, z: 0 }
  private speed: Spot = { x: 0, y: 0, z: 0 }
  private outcome: 'land' | 'same' | 'miss' = 'land'
  /** How far past the middle it comes down. */
  private off = 0
  /** You pressed before it was ready, so it starts as soon as it is. */
  private eager = false
  private random: () => number
  private happened: { type: Happening; strength: number }[] = []

  /** `row` starts that many along, for development. */
  constructor(animal: Animal, best = 0, random: () => number = Math.random, row = 0) {
    this.animal = animal; this.best = best; this.random = random; this.row = row
    this.here = start(row * EACH / 10)
    this.stacks.push(this.here); this.lay()
    this.at = { x: this.here.x, y: this.here.top, z: 0 }; this.was = { ...this.at }
  }
  private say(type: Happening, strength = 1) { this.happened.push({ type, strength }) }
  /** What has happened since the last time you asked. */
  read() { return this.happened.splice(0) }

  get next() { return this.stacks[this.stacks.indexOf(this.here) + 1]! }
  /** How far it is to the middle of the next stack, and which way. */
  get aim() { const { next: { x, z }, at } = this, dx = x - at.x, dz = z - at.z; return { far: Math.hypot(dx, dz), heading: Math.atan2(dz, dx) } }
  /** How hard it's being pressed, from 0 to 1. */
  get pressed() { return this.phase === 'pressed' ? Math.min(1, this.held / this.animal.full) : 0 }

  press() {
    if (this.phase !== 'ready') { this.eager = this.phase !== 'pressed'; return }
    this.held = 0; this.go('pressed'); this.say('press')
  }
  /** Changes your mind. */
  cancel() {
    this.eager = false
    if (this.phase === 'pressed') { this.go('ready'); this.say('cancel') }
  }
  release() {
    this.eager = false
    if (this.phase === 'pressed') this.leap(this.held)
  }
  private leap(held: number) {
    const { animal, at, here, next } = this, { far, heading } = this.aim, touch = reach(animal, held), total = touch * (1 + animal.slide), way = this.way = { x: Math.cos(heading), z: Math.sin(heading) }
    const end = on(here, at.x + way.x * total, at.z + way.z * total)
    this.off = total - far
    this.outcome = Math.abs(end.along) <= here.half && Math.abs(end.across) <= here.deep ? 'same' : Math.abs(this.off) <= next.half + animal.grip ? 'land' : 'miss'
    // It skids the last part of the way, but only once it's over the book.
    const gone = this.outcome === 'land' ? clamp(touch, Math.min(total, far - next.half + TOES), total) : total
    this.from = { ...at }
    this.hop = arc(animal, gone, this.outcome === 'same' ? 0 : next.top - at.y)
    this.go('hopping'); this.say('hop', this.held / animal.full)
  }

  step() {
    this.since += STEP
    this.was = { ...this.at }
    const slow = Math.exp(-16 * STEP)
    this.skid.x *= slow; this.skid.z *= slow
    if (this.phase === 'pressed') {
      const { full } = this.animal, before = this.held
      this.held += STEP
      if (before < full && this.held >= full) this.say('full')
    } else if (this.phase === 'hopping') this.fly()
    else if (this.phase === 'falling') this.fall()
    else if (this.phase === 'lying') { if (this.since >= LIE) this.climb() }
    else if (this.phase === 'returning') {
      const { from, here } = this, t = Math.min(1, this.since / BACK), rise = here.top - from.y
      this.at = { x: from.x + (here.x - from.x) * t, y: from.y + rise * t + 4 * (0.05 + rise * 0.5) * t * (1 - t), z: from.z + (here.z - from.z) * t }
      if (t === 1) { this.say('back'); this.ready() }
    }
  }
  private fly() {
    const { from, way, hop } = this, { up, down } = hop!, t = this.since, { gone, high } = along(hop!, Math.min(t, up + down))
    this.at = { x: from.x + way.x * gone, y: from.y + high, z: from.z + way.z * gone }
    if (t >= up + down) {
      if (this.outcome !== 'miss') return this.land(this.outcome === 'same' ? this.here : this.next)
      const v = hop!.far / (up + down)
      this.speed = { x: way.x * v, y: -2 * (hop!.peak - hop!.rise) / down, z: way.z * v }
      this.miss(); this.meet()
    } else if (t > up) this.meet()
  }
  /** Paper falls slowly. */
  private fall() {
    const { at, speed } = this, air = Math.exp(-2.6 * STEP)
    speed.x *= air; speed.z *= air; speed.y = Math.max(-0.75, speed.y - G * STEP * 0.6)
    at.x += speed.x * STEP; at.y += speed.y * STEP; at.z += speed.z * STEP
    if (!this.meet() && at.y <= 0) { at.y = 0; this.say('floor'); this.go('lying') }
  }
  /** Comes down on a stack further on, or bumps into the side of one. */
  private meet() {
    const { at, was, next: target } = this
    for (const s of this.stacks.slice(this.stacks.indexOf(this.here))) {
      if (this.phase === 'hopping' && (s === target || s === this.here)) continue
      const p = on(s, at.x, at.z), deep = s.half + BODY - Math.abs(p.along), wide = s.deep + BODY - Math.abs(p.across)
      if (at.y >= s.top || deep <= 0 || wide <= 0) continue
      if (s !== target && s !== this.here && was.y >= s.top && Math.abs(p.along) <= s.half + TOES && Math.abs(p.across) <= s.deep + TOES) {
        if (this.phase === 'falling') this.row = this.lost // It hadn't missed after all.
        this.say('skip'); this.land(s)
        return true
      }
      // Out by the nearest side.
      const c = Math.cos(s.heading), n = Math.sin(s.heading), k = deep < wide ? Math.sign(p.along) || 1 : Math.sign(p.across) || 1, side = deep < wide ? { x: c * k, z: n * k } : { x: -n * k, z: c * k }, out = Math.min(deep, wide)
      if (this.phase === 'hopping') { const v = this.hop!.far / (this.hop!.up + this.hop!.down); this.speed = { x: this.way.x * v, y: -0.2, z: this.way.z * v }; this.miss() }
      const into = this.speed.x * side.x + this.speed.z * side.z
      at.x += side.x * out; at.z += side.z * out
      if (into < 0) { this.speed.x -= side.x * into * 1.3; this.speed.z -= side.z * into * 1.3; if (into < -0.15) this.say('bump', clamp(-into / 1.5, 0.2, 1)) }
    }
    return false
  }
  private lost = 0
  private miss() {
    this.lost = this.row; this.row = 0
    this.say(this.off < 0 ? 'short' : 'long')
    this.go('falling')
  }
  private climb() {
    this.from = { ...this.at }; this.go('returning')
    // The same hop again, and easy ones after it.
    this.stacks.length = this.stacks.indexOf(this.here) + 2
    this.lay()
  }
  private land(s: Stack) {
    const { at, way, here, off } = this, straight = s === this.next, edge = straight && this.outcome === 'land' && Math.abs(off) > s.half, x = at.x, z = at.z
    if (straight && this.outcome === 'land') {
      const o = clamp(off, TOES - s.half, s.half - TOES)
      at.x = s.x + way.x * o; at.z = s.z + way.z * o
    } else {
      const p = on(s, x, z), c = Math.cos(s.heading), n = Math.sin(s.heading), a = clamp(p.along, TOES - s.half, s.half - TOES), b = clamp(p.across, TOES - s.deep, s.deep - TOES)
      at.x = s.x + c * a - n * b; at.z = s.z + n * a + c * b
    }
    at.y = s.top
    this.skid = { x: x - at.x, z: z - at.z }
    this.was = { ...at }
    if (s === here) this.say('same')
    else {
      this.here = s; this.row++
      this.stacks.splice(0, Math.max(0, this.stacks.indexOf(s) - BEHIND)); this.lay()
      this.say('land', this.row)
      if (edge) this.say('edge')
      if (straight && Math.abs(off) <= NEAT) this.say('neat')
      if (s.part !== here.part) this.say('part')
      if (this.row > this.best) { this.best = this.row; this.say('best', this.row) }
    }
    this.ready()
  }
  private ready() {
    this.hop = undefined; this.go('ready')
    if (this.eager) { this.eager = false; this.press() } else this.say('ready')
  }
  private go(phase: Phase) { this.phase = phase; this.since = 0 }
  /** Puts out more stacks. Each is as hard as the row will be when you get to it. */
  private lay() {
    const i = this.stacks.indexOf(this.here)
    while (this.stacks.length < i + 1 + AHEAD) this.stacks.push(next(this.animal, this.stacks.at(-1)!, this.row + this.stacks.length - i - 1, this.random))
  }
}
