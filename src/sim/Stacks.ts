import type { Animal } from './Animals.ts'
import { clamp, lerp } from './Noise.ts'

/** Four parts of the library, about ten stacks long, over and over. */
export const PARTS = ['picture', 'encyclopaedia', 'atlas', 'desk'] as const
export type Part = typeof PARTS[number]
export const PART_NAMES: Record<Part, string> = { picture: 'Picture books', encyclopaedia: 'The encyclopaedias', atlas: 'The atlases', desk: 'The librarian’s desk' }
/** How long each part is, in metres. */
export const EACH = 4.8
export const part = (x: number) => PARTS[Math.floor(Math.max(0, x) / EACH) % PARTS.length]!

/** Stacks until they're as small and as far apart as they get. */
export const HARDEST = 20
/** Metres. The middle of the table, and how far either side of it the stacks wander. */
const LANE = 0.13
/** Half of the atlas that you start on, and how far away the first stack is. */
export const ATLAS = { half: 0.155, deep: 0.2, high: 0.032, first: 0.36 }

/** A book: how wide, deep and thick it is in metres, which cover it has, how it's turned, and a number to choose a title with. */
export interface Book { wide: number; deep: number; thick: number; cover: number; turn: number; title: number }
export interface Stack {
  n: number
  part: Part
  x: number
  z: number
  /** The way you hop to get here, in radians: 0 is along the table and more is towards you. */
  heading: number
  /** Half of the top book, along that line and across it. */
  half: number
  deep: number
  /** How high the top is. */
  top: number
  /** From the bottom up. */
  books: Book[]
}

type Random = () => number
/** How hard it is after so many in a row, from 0 to 1. */
export const hard = (row: number) => clamp(row / HARDEST, 0, 1)

/** Half as wide as the top book, and how far it is from the one before. They shrink and spread out as the row goes on. */
export function size(a: Animal, row: number, random: Random) {
  const k = hard(row), most = Math.min(a.far * 0.92, 0.42 + 0.3 * k)
  return { half: 0.085 - 0.04 * k - random() * 0.01, gap: 0.24 + random() * (most - 0.24) }
}

const THICK: Record<Part, readonly [least: number, most: number, books: number, more: number]> = { picture: [0.009, 0.017, 6, 4], encyclopaedia: [0.036, 0.046, 2, 2], atlas: [0.017, 0.026, 2, 1], desk: [0.018, 0.036, 3, 2] }
function books(which: Part, half: number, random: Random) {
  const [least, most, count, more] = THICK[which], n = count + Math.floor(random() * (more + 1)), set = Math.floor(random() * 9), pile: Book[] = []
  for (let i = 0; i < n; i++) {
    // The ones underneath stick out a little, but never so far that they look like somewhere to land.
    const under = (n - 1 - i) / n, out = i === n - 1 ? 0 : 0.002 + random() * 0.006 + under * 0.006
    pile.push({
      wide: (half + out) * 2, deep: (half * 1.36 + out) * 2, thick: lerp(least, most, random()), title: Math.floor(random() * 1000),
      cover: which === 'encyclopaedia' ? set : Math.floor(random() * 9), turn: i === n - 1 ? 0 : (random() - 0.5) * (which === 'encyclopaedia' ? 0.1 : 0.3),
    })
    if (i && which !== 'encyclopaedia' && pile[i]!.cover === pile[i - 1]!.cover) pile[i]!.cover = (pile[i]!.cover + 4) % 9
  }
  return pile
}
export const start = (x = 0): Stack => ({ n: 0, part: part(x), x, z: 0, heading: 0, half: ATLAS.half, deep: ATLAS.deep, top: ATLAS.high, books: [] })

/** The stack after `last`. It's always further along the table, and its top is never more than 7 cm above or below. */
export function next(a: Animal, last: Stack, row: number, random: Random): Stack {
  const n = last.n + 1, { half, gap: chosen } = size(a, row, random), gap = n === 1 ? ATLAS.first : chosen
  // Back towards the middle if it has wandered.
  const heading = clamp((random() - 0.5) * 1 - last.z / LANE * 0.3, -0.62, 0.62), z = clamp(last.z + Math.sin(heading) * gap, -LANE, LANE), turned = Math.asin((z - last.z) / gap)
  const x = last.x + Math.cos(turned) * gap, which = part(x), pile = books(which, half, random)
  const top = () => pile.reduce((sum, b) => sum + b.thick, 0)
  while (pile.length > 1 && top() > last.top + 0.07) pile.shift()
  while (top() < last.top - 0.07) pile.unshift({ ...pile[0]!, turn: (random() - 0.5) * 0.2, cover: Math.floor(random() * 9), title: Math.floor(random() * 1000) })
  return { n, part: which, x, z, heading: turned, half, deep: half * 1.36, top: top(), books: pile }
}
/** Where a place is on a stack, in metres along the way you hop to it and across. */
export function on({ x, z, heading }: Stack, px: number, pz: number) {
  const c = Math.cos(heading), s = Math.sin(heading), dx = px - x, dz = pz - z
  return { along: dx * c + dz * s, across: dz * c - dx * s }
}
