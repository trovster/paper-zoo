import type { Animal } from './Animals.ts'
import { clamp, lerp } from './Noise.ts'

export const G = 9.81
/** How far a press sends it, in metres. It grows evenly, so a tenth of a second is worth the same all the way along. */
export const reach = (a: Animal, held: number) => lerp(a.near, a.far, clamp(held / a.full, 0, 1))
/** The press that goes a certain distance, in seconds. */
export const press = (a: Animal, far: number) => (far / (1 + a.slide) - a.near) / (a.far - a.near) * a.full

/** A hop from one height to another, `far` along the ground. */
export interface Arc { far: number; /** Up, from where it starts to where it comes down. */ rise: number; /** Its highest point above the start. */ peak: number; /** Seconds going up, and coming down. */ up: number; down: number }
/**
 * The next stack's height only changes how the hop looks, and never how far it goes: there's one thing to judge. A higher landing gets a higher
 * hop, so that it always comes down onto the book.
 */
export function arc(a: Animal, far: number, rise = 0): Arc {
  const angle = a.loft * Math.PI / 180, v = Math.sqrt(far * G / Math.sin(2 * angle)) * Math.sin(angle), up = v / G
  return { far, rise, peak: v * v / 2 / G + Math.max(0, rise) * 0.9, up, down: up / Math.sqrt(a.float) }
}
/** How far along it is and how high, `t` seconds after it left. It carries on down past the landing, for the ones that miss. */
export function along({ far, rise, peak, up, down }: Arc, t: number) {
  const s = t < up ? 1 - t / up : (t - up) / down
  return { gone: far * t / (up + down), high: t < up ? peak * (1 - s * s) : peak - (peak - rise) * s * s }
}
