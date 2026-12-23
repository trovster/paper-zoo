/** How each animal springs. The paper only changes how it looks. */
interface Animal {
  name: string
  about: string
  /** The shortest and longest hop, in metres. */
  near: number
  far: number
  /** Seconds to press it flat. */
  full: number
  /** How steeply it takes off, in degrees. */
  loft: number
  /** How far past the edge its feet still hold, in metres. */
  grip: number
  /** How far it skids as it lands, as a share of the hop. */
  slide: number
  /** Gravity on the way down, as a share of the real thing. */
  float: number
}
export const ANIMALS = {
  frog: { name: 'Frog', about: 'Good at everything', near: 0.12, far: 0.75, full: 1.1, loft: 48, grip: 0.018, slide: 0.03, float: 1 },
  rabbit: { name: 'Rabbit', about: 'A quick press and a high hop', near: 0.1, far: 0.62, full: 0.75, loft: 62, grip: 0.015, slide: 0, float: 1 },
  crane: { name: 'Crane', about: 'Opens its wings and glides down', near: 0.12, far: 0.8, full: 1.25, loft: 52, grip: 0.012, slide: 0, float: 0.35 },
  fox: { name: 'Fox', about: 'Long, low and fast', near: 0.18, far: 0.9, full: 1, loft: 36, grip: 0.015, slide: 0.06, float: 1 },
  kangaroo: { name: 'Kangaroo', about: 'A slow press, and the furthest reach', near: 0.14, far: 0.95, full: 1.6, loft: 56, grip: 0.015, slide: 0, float: 1 },
  cat: { name: 'Cat', about: 'Its claws catch the edge, so it’s the easiest', near: 0.1, far: 0.66, full: 1.25, loft: 46, grip: 0.03, slide: 0, float: 1 },
} satisfies Record<string, Animal>
export type AnimalId = keyof typeof ANIMALS
export const ANIMAL_IDS = Object.keys(ANIMALS) as AnimalId[]
export type { Animal }
