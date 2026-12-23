import { AdditiveBlending, BufferAttribute, BufferGeometry, CylinderGeometry, DirectionalLight, DoubleSide, Fog, Group, HemisphereLight, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Points, PointsMaterial, SphereGeometry, TorusGeometry } from 'three'
import type { Material } from 'three'
import { mulberry32, smooth } from '../sim/Noise.ts'
import { ATLAS, part } from '../sim/Stacks.ts'
import type { Part, Stack } from '../sim/Stacks.ts'
import { ATLAS_TITLE, COVER, SLIP, TITLE_SHAPE, WORLD, printed, sign, stamp, title } from './Print.ts'
import { C, COVERS, DUSK, Shapes, low } from './Shapes.ts'

/** Metres: how long each piece of the library is, the back of the table, the front of the shelves and the floor. */
const BAY = 1.6
const TABLE = -0.62
const SHELF = -1.9
const FLOOR = -0.74
const GAP = 0.36
/** How far the library goes on either side of the middle of the picture. */
const LEFT = 2.6
const RIGHT = 7
/** Seconds for a stack to drop into place, or to be tidied away. */
const DROP = 0.5
const TIDY = 0.28
const DUST = 70
/** How far the leather goes behind the atlas. */
const PAD = 0.56
const SPINES = ['#8f4334', '#34607d', '#a2782f', '#3d6b4b', '#5c4570', '#9a5630', '#28505a', '#823a49', '#a89a78']
const SETS = ['#7a3430', '#2f5570', '#3d6b4b', '#5c4570']
const turned = new Matrix4()

/** One book lying flat, with its spine towards you and its underside at `y`. */
function book(s: Shapes, { wide, deep, thick, cover, turn, title: n }: Stack['books'][number], y: number, which: Part) {
  const w = wide / 2, d = deep / 2, b = Math.min(0.0028, thick * 0.14), colour = COVERS[cover]!, z = d + 0.0026
  s.place = turned.makeRotationY(turn).setPosition(0, y, 0).clone()
  s.box([-w, w, 0, b, -d, d], colour).box([-w, w, thick - b, thick, -d, d], colour).box([-w + 0.004, w - 0.004, b, thick - b, -d + 0.004, d - 0.002], C.pages).box([-w, w, 0, thick, d - 0.003, d + 0.002], colour)
  const high = Math.min(thick * 0.6, wide * 0.7 / TITLE_SHAPE), long = high * TITLE_SHAPE / 2, middle = thick / 2, x = which === 'encyclopaedia' ? 0 : ((n % 7) / 7 - 0.5) * (wide * 0.86 - long * 2)
  s.picture(title(which, n), [x - long, middle - high / 2, z], [x + long, middle - high / 2, z], [x + long, middle + high / 2, z], [x - long, middle + high / 2, z])
  if (which === 'encyclopaedia') for (const k of [-0.94, -0.84, 0.8, 0.9]) s.face(C.gold, [w * k, 0, z], [w * k + 0.004, 0, z], [w * k + 0.004, thick, z], [w * k, thick, z])
}
/** A thin frame, lying on a cover. */
function frame(s: Shapes, w: number, d: number, y: number, thin: number, colour: string) {
  for (const [a, b, c, e] of [[-w, w, d - thin, d], [-w, w, -d, thin - d], [-w, thin - w, -d, d], [w - thin, w, -d, d]] as const) s.face(colour, [a, y, e], [b, y, e], [b, y, c], [a, y, c])
}
/** Where the slip for the date is on a top book, across from its middle, and how big it is. */
const slip = ({ half, deep }: Stack) => { const wide = Math.min(0.05, half * 0.95); return { wide, high: wide * 0.75, z: deep - wide * 0.375 - 0.012 } }

function pile(stack: Stack) {
  const s = new Shapes()
  if (!stack.books.length) {
    // The big atlas that the paper starts on.
    const { half: w, deep: d, high } = ATLAS
    s.box([-w, w, 0, 0.004, -d, d], C.leatherDark).box([-w + 0.006, w - 0.006, 0.004, high - 0.004, -d + 0.006, d - 0.003], C.pages).box([-w, w, 0, high, d - 0.004, d + 0.003], C.leatherDark, C.leather).box([-w, w, high - 0.004, high, -d, d], C.leatherDark, C.leather)
    frame(s, w - 0.01, d - 0.01, high + 0.0004, 0.0016, C.gold); frame(s, w - 0.0145, d - 0.0145, high + 0.0004, 0.0007, C.gold)
    s.picture(ATLAS_TITLE, [-0.09, 0.003, d + 0.0036], [0.09, 0.003, d + 0.0036], [0.09, high - 0.003, d + 0.0036], [-0.09, high - 0.003, d + 0.0036])
  } else {
    let y = 0
    for (const b of stack.books) { book(s, b, y, stack.part); y += b.thick }
    s.place = undefined
    const { half: w, deep: d } = stack, at = slip(stack), top = y + 0.0005
    frame(s, w - 0.006, d - 0.006, top, 0.0012, COVERS[stack.books.at(-1)!.cover] === '#e6d5ac' ? '#b98b4a' : '#f3dca4')
    s.picture(SLIP, [-at.wide / 2, top, at.z + at.high / 2], [at.wide / 2, top, at.z + at.high / 2], [at.wide / 2, top, at.z - at.high / 2], [-at.wide / 2, top, at.z - at.high / 2])
  }
  return s
}

/** Shelves of books, dim enough for the stacks to stand out. x runs from 0 to the length of a bay. */
function shelves(which: Part, random: () => number, first: boolean) {
  const s = new Shapes(), z = SHELF, back = z - 0.3
  s.face(C.carpet, [0, FLOOR, z], [BAY, FLOOR, z], [BAY, FLOOR, TABLE], [0, FLOOR, TABLE])
  s.face(C.back, [0, FLOOR, back], [BAY, FLOOR, back], [BAY, 2.4, back], [0, 2.4, back])
  s.box([-0.025, 0.025, FLOOR, 2.4, back, z + 0.012], C.shelfDark)
  const spine = (x: number, y: number, wide: number, high: number, deep: number, colour: string, lean = 0, band = 0) => {
    s.face(colour, [x, y, deep], [x + wide, y, deep], [x + wide + lean, y + high, deep], [x + lean, y + high, deep]).face('#cdbf9c', [x + lean, y + high, deep], [x + wide + lean, y + high, deep], [x + wide + lean, y + high, deep - 0.18], [x + lean, y + high, deep - 0.18])
    s.face(colour, [x, y, deep - 0.18], [x, y, deep], [x + lean, y + high, deep], [x + lean, y + high, deep - 0.18])
    if (band) s.face('#d9c489', [x + 0.004, y + high * band, deep + 0.001], [x + wide - 0.004, y + high * band, deep + 0.001], [x + wide - 0.004, y + high * (band + 0.09), deep + 0.001], [x + 0.004, y + high * (band + 0.09), deep + 0.001])
  }
  const plank = (y: number) => s.box([0.025, BAY - 0.025, y - 0.028, y, back, z], C.shelf)
  const row = (y: number) => {
    plank(y)
    let run = 0, colour = SETS[0]!, high = 0.25
    for (let x = 0.035 + random() * 0.03; x < BAY - 0.09;) {
      if (which === 'encyclopaedia') {
        if (run-- <= 0) { run = 9 + Math.floor(random() * 6); colour = SETS[Math.floor(random() * 4)]!; high = 0.235 + random() * 0.05; x += 0.012 }
        if (x > BAY - 0.09) break
        spine(x, y, 0.047, high, z - 0.03, colour, 0, 0.7); s.face('#d9c489', [x + 0.004, y + 0.03, z - 0.029], [x + 0.043, y + 0.03, z - 0.029], [x + 0.043, y + 0.042, z - 0.029], [x + 0.004, y + 0.042, z - 0.029])
        x += 0.049
      } else {
        const small = which === 'picture', wide = small ? 0.014 + random() * 0.022 : 0.03 + random() * 0.05, tall = small ? 0.17 + random() * 0.12 : 0.2 + random() * 0.1, lean = random() < 0.08 ? 0.03 : 0
        if (small && random() < 0.09 && x < BAY - 0.3) { cover(x + 0.02, y, 0.17, 0.2, Math.floor(random() * 3)); x += 0.22; continue }
        if (random() < 0.05) { x += 0.09; continue }
        spine(x, y, wide, tall, z - 0.02 - random() * 0.04, small ? COVERS[Math.floor(random() * 8)]! : SPINES[Math.floor(random() * 9)]!, lean, random() < 0.65 ? 0.66 : 0)
        x += wide + lean + 0.002
      }
    }
  }
  /** A picture book facing out. */
  const cover = (x: number, y: number, wide: number, high: number, n: number) => { s.picture(COVER(n), [x, y, z - 0.05], [x + wide, y, z - 0.05], [x + wide, y + high, z - 0.1], [x, y + high, z - 0.1]) }
  const level = (i: number) => FLOOR + 0.06 + i * GAP
  if (which === 'atlas') {
    // Map drawers, with the biggest map on the wall above them.
    for (let y = FLOOR; y < 0.1; y += 0.12) {
      s.box([0.03, BAY - 0.03, y + 0.004, y + 0.114, back, z + 0.05], C.shelf, C.woodLight)
      for (const x of [0.4, 1.2]) s.box([x - 0.05, x + 0.05, y + 0.045, y + 0.062, z + 0.05, z + 0.062], C.brass)
    }
    s.box([0, BAY, 0.1, 0.13, back, z + 0.07], C.shelfDark, C.shelf).face('#8fb5a2', [0, 0.13, back + 0.01], [BAY, 0.13, back + 0.01], [BAY, 2.4, back + 0.01], [0, 2.4, back + 0.01])
    s.box([0.16, 1.44, 0.24, 0.93, back + 0.01, back + 0.03], C.shelfDark).picture(WORLD, [0.18, 0.26, back + 0.034], [1.42, 0.26, back + 0.034], [1.42, 0.91, back + 0.034], [0.18, 0.91, back + 0.034])
  } else if (which === 'desk') {
    // Little drawers of cards, and a wall with notes on it.
    for (let y = FLOOR; y < 0.05; y += 0.1) for (let x = 0.03; x < BAY - 0.1; x += 0.194) {
      s.box([x, x + 0.186, y + 0.004, y + 0.094, back, z + 0.04], C.shelf, C.woodLight).box([x + 0.05, x + 0.136, y + 0.05, y + 0.078, z + 0.04, z + 0.044], C.cream).box([x + 0.083, x + 0.103, y + 0.02, y + 0.036, z + 0.04, z + 0.054], C.brass)
    }
    s.box([0, BAY, 0.06, 0.09, back, z + 0.06], C.shelfDark, C.shelf).face('#8fb5a2', [0, 0.09, back + 0.01], [BAY, 0.09, back + 0.01], [BAY, 2.4, back + 0.01], [0, 2.4, back + 0.01])
    s.box([0.3, 1.3, 0.26, 0.86, back + 0.01, back + 0.03], C.shelfDark).box([0.33, 1.27, 0.29, 0.83, back + 0.02, back + 0.034], '#c49a62')
    for (let i = 0; i < 9; i++) { const x = 0.38 + i % 5 * 0.175 + random() * 0.03, y = i < 5 ? 0.6 + random() * 0.06 : 0.36 + random() * 0.06; s.face([C.white, C.yellow, '#f3b3bf', '#bfe0ee'][Math.floor(random() * 4)]!, [x, y, back + 0.037], [x + 0.12, y + 0.004, back + 0.037], [x + 0.118, y + 0.14, back + 0.037], [x - 0.002, y + 0.136, back + 0.037]) }
  } else for (let i = 0; i < 8; i++) row(level(i))
  if (first) {
    // A sign along the front of a shelf, or up on the wall.
    const y = level(3), wall = which === 'atlas' || which === 'desk', [low, front] = wall ? [0.98, back + 0.05] : [y - 0.064, z + 0.02]
    s.box([0.46, 1.14, low - 0.008, low + 0.115, front - 0.02, front], C.shelfDark).picture(sign(which), [0.47, low, front + 0.002], [1.13, low, front + 0.002], [1.13, low + 0.107, front + 0.002], [0.47, low + 0.107, front + 0.002])
  }
  return s
}

/** The table, and what's been left at the back of it. */
function table(which: Part, random: () => number, i: number) {
  const s = new Shapes(), z0 = 1.5, n = 12, deep = (z0 - TABLE) / n
  for (let i = 0; i < n; i++) s.face(C.boards[(i * 3 + 1) % 4]!, [0, 0, z0 - i * deep], [BAY, 0, z0 - i * deep], [BAY, 0, z0 - (i + 1) * deep], [0, 0, z0 - (i + 1) * deep])
  s.face('#a9733c', [0, 0.0006, z0], [0.004, 0.0006, z0], [0.004, 0.0006, TABLE], [0, 0.0006, TABLE])
  s.box([0, BAY, -0.05, 0.0004, TABLE - 0.02, TABLE], C.edge)
  // The desk that the atlas is on has leather let into it.
  const [from, to] = i === -1 ? [BAY - PAD, BAY] : i === 0 ? [0, PAD * 0.8] : [0, 0], y = 0.0009
  if (to > from) {
    s.face(C.pad, [from, y, 0.46], [to, y, 0.46], [to, y, -0.4], [from, y, -0.4])
    const end = i ? from : to
    for (const [inset, thin] of [[0.014, 0.003], [0.021, 0.0012]] as const) {
      const e = i ? end + inset : end - inset, a = i ? e : 0, b = i ? BAY : e, up = y + 0.0005, bar = (x0: number, x1: number, z0: number, z1: number) => s.face(C.gold, [x0, up, z1], [x1, up, z1], [x1, up, z0], [x0, up, z0])
      bar(a, b, 0.46 - inset - thin, 0.46 - inset); bar(a, b, -0.4 + inset, -0.4 + inset + thin); bar(i ? e : e - thin, i ? e + thin : e, -0.4 + inset, 0.46 - inset)
    }
  }
  const things: Record<Part, (x: number, z: number) => void> = {
    picture(x, z) {
      if (random() < 0.5) { pot(x, z); return }
      let at = x - 0.14
      s.box([at - 0.012, at, 0, 0.1, z - 0.07, z + 0.07], C.red)
      for (let i = 0; i < 9; i++) { const wide = 0.012 + random() * 0.018, high = 0.15 + random() * 0.08; s.box([at, at + wide, 0, high, z - 0.08, z + 0.07], COVERS[Math.floor(random() * 8)]!); at += wide + 0.001 }
      s.box([at, at + 0.012, 0, 0.1, z - 0.07, z + 0.07], C.red)
    },
    encyclopaedia(x, z) { lamp(x, z) },
    atlas(x, z) {
      if (random() < 0.4) { for (let i = 0; i < 4; i++) s.add(new CylinderGeometry(0.018, 0.018, 0.44, 8).rotateZ(Math.PI / 2).translate(x, i < 3 ? 0.018 : 0.05, z + (i < 3 ? i * 0.037 : 0.02)), i % 2 ? C.white : C.pages); return }
      s.drum([x, 0, z], 0.07, 0.05, 0.02, C.shelfDark).drum([x, 0.02, z], 0.01, 0.01, 0.05, C.brass, 6)
      s.add(new SphereGeometry(0.1, 14, 9).translate(x, 0.175, z), '#6db1c4').add(new TorusGeometry(0.112, 0.004, 4, 20).rotateY(0.5).translate(x, 0.175, z), C.brass)
      for (const [a, b, r] of [[0.4, 0.4, 0.045], [1.3, -0.2, 0.05], [0.9, 0.9, 0.03], [2.2, 0.3, 0.04]] as const) s.add(new SphereGeometry(r, 6, 4).scale(1, 1, 0.3).translate(0, 0, 0.092).rotateX(-b).rotateY(a - 1.2).translate(x, 0.175, z), a > 1 ? C.leaf : '#e8c56a')
    },
    desk(x, z) {
      const which = Math.floor(random() * 3)
      if (which === 0) lamp(x, z)
      else if (which === 1) {
        s.drum([x, 0, z], 0.045, 0.045, 0.012, C.dark).add(new SphereGeometry(0.038, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(x, 0.012, z), C.brass).drum([x, 0.05, z], 0.005, 0.005, 0.012, C.dark, 6)
        s.box([x + 0.12, x + 0.22, 0, 0.018, z - 0.035, z + 0.035], C.slate, '#7a2f34').drum([x + 0.3, 0, z], 0.02, 0.016, 0.03, C.shelfDark, 8).drum([x + 0.3, 0.03, z], 0.008, 0.008, 0.025, C.woodLight, 8).ball([x + 0.3, 0.066, z], 0.017, C.woodLight)
      } else { s.drum([x, 0, z], 0.036, 0.04, 0.09, C.blue).add(new TorusGeometry(0.026, 0.006, 5, 10).translate(x + 0.046, 0.046, z), C.blue).drum([x, 0.0905, z], 0.034, 0.034, 0.0005, '#5b3a1c'); pot(x + 0.2, z) }
    },
  }
  const pot = (x: number, z: number) => { s.drum([x, 0, z], 0.034, 0.038, 0.09, C.steel, 10); for (let i = 0; i < 5; i++) { const a = i * 1.3 + random(); s.bar([x, 0.03, z], [x + Math.cos(a) * 0.035, 0.17 + random() * 0.03, z + Math.sin(a) * 0.03], 0.007, [C.yellow, C.red, C.blue, C.leaf, C.orange][i]!) } }
  const lamp = (x: number, z: number) => {
    s.drum([x, 0, z], 0.07, 0.06, 0.016, C.brass, 14).bar([x, 0.01, z], [x, 0.27, z], 0.011, C.brass)
    s.add(new CylinderGeometry(0.052, 0.052, 0.26, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(0.15).translate(x, 0.262, z + 0.01), C.lamp).box([x - 0.12, x + 0.12, 0.256, 0.262, z - 0.03, z + 0.05], '#fff0bd')
  }
  things[which](0.36 + random() * 0.2, -0.5); if (random() < 0.7) things[which](1.05 + random() * 0.2, -0.49)
  return s
}

interface Bay { root: Group; meshes: Mesh[] }
interface Pile { root: Group; mesh: Mesh; mark?: Mesh<PlaneGeometry, MeshBasicMaterial>; /** Seconds since it was put out. */ age: number; /** And since it was tidied away. */ gone?: number; marked: number }

/** The table goes on for as long as you do. What's behind you is put away, and what's ahead is got out. */
export class LibraryView {
  readonly root = new Group()
  readonly fog = new Fog(DUSK, 3.4, 8.2)
  /** Called as a stack lands on the table. */
  thud?: () => void
  private sun = new DirectionalLight('#ffeccb', 2.5)
  private lit: Material = low({ map: printed() })
  private dim: Material = low({ map: printed(), color: '#a0978d' })
  private beam = new MeshBasicMaterial({ color: '#ffdf9e', transparent: true, opacity: 0.05, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, fog: false })
  private ink = stamp()
  private bays = new Map<number, Bay>()
  private piles = new Map<Stack, Pile>()
  private dust: Points<BufferGeometry, PointsMaterial>
  private calm: boolean

  constructor(calm: boolean) {
    this.calm = calm
    const { sun } = this, { shadow } = sun, random = mulberry32(2), at = new Float32Array(DUST * 3)
    sun.castShadow = true; shadow.mapSize.setScalar(2048); shadow.radius = 1.6; shadow.bias = -0.0004; shadow.normalBias = 0.002
    Object.assign(shadow.camera, { left: -1.25, right: 1.25, top: 1.1, bottom: -1.1, near: 0.5, far: 7 })
    for (let i = 0; i < at.length; i++) at[i] = random()
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(at, 3))
    this.dust = new Points(g, new PointsMaterial({ color: '#fff0c4', size: 0.006, transparent: true, opacity: 0.5, depthWrite: false, fog: false })); this.dust.frustumCulled = false
    this.motes = Float32Array.from(at)
    this.root.add(sun, sun.target, new HemisphereLight('#fff3dc', '#b98552', 1.9), this.dust)
  }
  private motes: Float32Array
  private time = 0

  /** `x` is the middle of the picture. `flow` is how much time has passed in the library, which stops while you choose your paper. */
  update(x: number, z: number, stacks: readonly Stack[], flow: number, dt: number) {
    this.time += flow
    // In whole pixels of the shadow, so that its edges don't crawl.
    const step = 2.5 / 2048 * 8, sx = Math.round(x / step) * step, sz = Math.round(z / step) * step
    this.sun.target.position.set(sx + 0.1, 0, sz); this.sun.position.set(sx - 0.75, 3, sz + 2.1)
    for (let i = Math.floor((x - LEFT) / BAY); i <= Math.floor((x + RIGHT) / BAY); i++) if (!this.bays.has(i)) this.build(i)
    for (const [i, bay] of this.bays) if ((i + 1) * BAY < x - LEFT - BAY || i * BAY > x + RIGHT + BAY) { for (const m of bay.meshes) m.geometry.dispose(); bay.root.removeFromParent(); this.bays.delete(i) }
    for (const s of stacks) if (!this.piles.has(s)) this.put(s)
    for (const [s, p] of this.piles) {
      if (!stacks.includes(s)) p.gone = (p.gone ?? 0) + dt
      const before = p.age
      p.age += dt; p.marked += dt
      if (before < DROP * 0.62 && p.age >= DROP * 0.62) this.thud?.()
      // Ones behind you stay until they're out of sight, and ones ahead are lifted away.
      const passed = p.gone !== undefined && s.x < x, t = Math.min(1, p.age / DROP), bounce = this.calm ? 1 : t < 0.62 ? (t / 0.62) ** 2 : 1 - 0.05 * Math.sin((t - 0.62) / 0.38 * Math.PI), up = passed || p.gone === undefined ? 0 : (p.gone / TIDY) ** 2
      p.root.position.y = (1 - bounce) * 0.55 + up * 0.55; p.root.visible = p.age > 0; p.root.scale.setScalar(Math.max(0.001, 1 - (up > 0.3 ? up - 0.3 : 0)))
      if (p.mark) { const k = smooth(0, 0.12, p.marked); p.mark.material.opacity = k * 0.9; p.mark.scale.setScalar(1.5 - 0.5 * k) }
      if (p.gone !== undefined && (passed ? s.x < x - 1.6 : p.gone > TIDY)) this.lose(s, p)
    }
    const position = this.dust.geometry.attributes.position as BufferAttribute, { motes, time } = this, wrap = (v: number) => v - Math.floor(v)
    for (let i = 0; i < DUST; i++) position.setXYZ(i, x + (wrap(motes[i * 3]! + (time * 0.012 - x) / 2.4) - 0.5) * 2.4, 0.02 + wrap(motes[i * 3 + 1]! - time * 0.009) * 0.7, z - 0.7 + wrap(motes[i * 3 + 2]! + Math.sin(time * 0.2 + i) * 0.02) * 1.3)
    position.needsUpdate = true
  }
  private build(i: number) {
    const x = i * BAY, which = part(x + BAY / 2), random = mulberry32(i * 97 + 11), root = new Group(), first = i <= 0 ? i === 0 : part(x - BAY / 2) !== which
    const back = shelves(which, random, first).mesh(this.dim), front = table(which, random, i).mesh(this.lit), light = new Shapes(), lean = 0.5
    front.castShadow = front.receiveShadow = true
    if (i % 2 === 0) for (const [a, wide] of [[0.1, 0.34], [0.62, 0.22]] as const) light.face('#ffffff', [a - lean, 2.2, -1.7], [a + wide - lean, 2.2, -1.7], [a + wide * 1.3 + lean, 0, 0.5], [a + lean, 0, 0.5])
    root.position.x = x
    const meshes = [back, front]
    if (i % 2 === 0) { const beams = light.mesh(this.beam); beams.renderOrder = 5; meshes.push(beams) }
    root.add(...meshes); this.root.add(root); this.bays.set(i, { root, meshes })
  }
  private put(stack: Stack) {
    const mesh = pile(stack).mesh(this.lit), root = new Group()
    mesh.castShadow = mesh.receiveShadow = true
    root.position.set(stack.x, 0, stack.z); root.rotation.y = -stack.heading
    root.add(mesh); this.root.add(root)
    // One after another. The atlas was there already.
    const waiting = [...this.piles.values()].filter(p => p.age < 0.01).length
    this.piles.set(stack, { root, mesh, age: stack.n ? -0.12 * waiting : 9, marked: 0 })
  }
  /** Stamps the date in a book. */
  stamp(stack: Stack) {
    const p = this.piles.get(stack)
    if (!p || p.mark || !stack.books.length) return
    const at = slip(stack)
    p.mark = new Mesh(new PlaneGeometry(at.wide * 0.86, at.wide * 0.86 * 208 / 384).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: this.ink, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))
    p.mark.position.set(0.002, stack.top + 0.0009, at.z + 0.003); p.mark.rotation.y = 0.16; p.mark.renderOrder = 2; p.marked = 0
    p.root.add(p.mark)
  }
  private lose(s: Stack, p: Pile) { p.root.removeFromParent(); p.mesh.geometry.dispose(); p.mark?.geometry.dispose(); p.mark?.material.dispose(); this.piles.delete(s) }
  /** Puts every stack away, to start again. */
  clear() { for (const [s, p] of this.piles) this.lose(s, p) }
  dispose() {
    this.clear()
    for (const { meshes, root } of this.bays.values()) { for (const m of meshes) m.geometry.dispose(); root.removeFromParent() }
    this.bays.clear(); this.root.removeFromParent()
    for (const m of [this.lit, this.dim, this.beam, this.dust.material]) m.dispose()
    this.dust.geometry.dispose(); this.ink.dispose(); this.sun.dispose()
  }
}
