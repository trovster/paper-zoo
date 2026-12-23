import {
  AmbientLight, BackSide, BufferAttribute, BufferGeometry, DirectionalLight, FrontSide, Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, MeshLambertMaterial, PerspectiveCamera, Scene, Vector3,
} from 'three'
import type { WebGLRenderer } from 'three'
import { ANIMAL_IDS } from '../sim/Animals.ts'
import type { AnimalId } from '../sim/Animals.ts'
import { COLUMNS, FOLDS, LONG, WIDE } from '../sim/Folds.ts'
import type { Corner } from '../sim/Folds.ts'
import { clamp, lerp, smooth } from '../sim/Noise.ts'
import { texture } from './Papers.ts'
import type { PaperId } from './Papers.ts'

/** The sheet is smaller than A4, or the animals would be bigger than the books. */
export const SHEET = 0.62
/** How steeply the sheet stands once it's folded in half, in radians. */
const TENT = 1.2
const EYE = 8
const a = new Vector3(), b = new Vector3(), c = new Vector3(), u = new Vector3(), w = new Vector3()

/** One corner of the grid: where it is on the flat sheet and on the animal, and how it moves. */
interface Point { sheet: readonly [number, number]; body: Corner; crouch: Corner; air: Corner; /** When it folds, from 0 to 1. */ late: number; /** 1, or -1 for the mirrored half. */ side: number; now: Vector3 }

function unfold(id: AnimalId) {
  const { rows, corners, crouch, air, size } = FOLDS[id], sized = ([x, y, z]: Corner = [0, 0, 0]): Corner => [x * size, y * size, z * size], points: Point[][][] = [], triangles: Point[] = [], creases: Point[] = []
  for (const side of [1, -1]) {
    const half = corners.map((row, r) => row.map((body, column): Point => {
      const key = `${r},${column}`
      // The body first, and then what sticks out of it.
      return { sheet: [COLUMNS[column]! * side, LONG / 2 - rows[r]!], body: sized(body), crouch: sized(crouch[key]), air: sized(air[key]), late: Math.min(1, Math.abs(r / (rows.length - 1) - 0.5) * 1.3 + column * 0.12), side, now: new Vector3() }
    }))
    points.push(half)
    const at = (r: number, column: number) => half[r]![column]!, far = (p: Point, q: Point) => Math.hypot(p.body[0] - q.body[0], p.body[1] - q.body[1], p.body[2] - q.body[2])
    // Mirrored, the triangles would face the other way.
    const add = (p: Point, q: Point, s: Point) => triangles.push(...(side > 0 ? [p, s, q] : [p, q, s]))
    for (let r = 0; r < rows.length; r++) for (let column = 0; column < 4; column++) {
      if (column < 3) creases.push(at(r, column), at(r, column + 1))
      if (r + 1 === rows.length) continue
      creases.push(at(r, column), at(r + 1, column))
      if (column === 3) continue
      const p = at(r, column), q = at(r, column + 1), s = at(r + 1, column), t = at(r + 1, column + 1)
      // Each square bends along its shorter diagonal.
      if (far(p, t) < far(q, s)) { add(p, q, t); add(p, t, s); creases.push(p, t) } else { add(p, q, s); add(q, t, s); creases.push(q, s) }
    }
  }
  return { points, triangles, creases }
}

export interface Pose { /** 0 is a flat sheet, facing up, and 1 is the animal. */ fold: number; /** How far it's pressed down, 0 to 1. */ crouch: number; /** How far it's stretched out in the air, 0 to 1. */ air: number; /** Turns the wings up and down. */ flap?: number }

/** A sheet of paper that folds into an animal, facing along x. */
export class AnimalView {
  readonly root = new Group()
  readonly id: AnimalId
  private parts: ReturnType<typeof unfold>
  private geometry = new BufferGeometry()
  private edges = new BufferGeometry()
  private eyes = new BufferGeometry()
  private sides = [FrontSide, BackSide].map(side => new MeshLambertMaterial({ side, shadowSide: side, flatShading: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }))
  private lines: LineSegments<BufferGeometry, LineBasicMaterial>
  private pupils: Mesh<BufferGeometry, MeshBasicMaterial>
  private high: number

  constructor(id: AnimalId, paper: PaperId) {
    this.id = id
    this.parts = unfold(id)
    this.high = Math.max(...FOLDS[id].corners.map(r => r[0][1])) * FOLDS[id].size
    const { triangles, creases } = this.parts, n = triangles.length
    this.geometry.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3))
    // The shading comes from the triangles, but the shader still wants these.
    this.geometry.setAttribute('normal', new BufferAttribute(new Float32Array(n * 3).fill(0.577), 3))
    this.geometry.setAttribute('uv', new BufferAttribute(new Float32Array(triangles.flatMap(({ sheet: [x, y] }) => [x / WIDE + 0.5, y / LONG + 0.5])), 2))
    this.edges.setAttribute('position', new BufferAttribute(new Float32Array(creases.length * 3), 3))
    this.eyes.setAttribute('position', new BufferAttribute(new Float32Array(EYE * 2 * 9), 3))
    this.lines = new LineSegments(this.edges, new LineBasicMaterial({ color: '#3a3428', transparent: true, opacity: 0.2 }))
    this.pupils = new Mesh(this.eyes, new MeshBasicMaterial({ color: '#24333a', side: 2 }))
    const meshes = this.sides.map(m => new Mesh(this.geometry, m))
    meshes[0]!.castShadow = true
    for (const mesh of meshes) mesh.receiveShadow = true
    for (const mesh of [...meshes, this.lines, this.pupils]) mesh.frustumCulled = false
    this.root.scale.setScalar(0.001)
    this.root.add(...meshes, this.lines, this.pupils)
    this.setPaper(paper); this.pose({ fold: 0, crouch: 0, air: 0 })
  }
  setPaper(paper: PaperId) {
    for (const [i, back] of [false, true].entries()) { const m = this.sides[i]!; m.map?.dispose(); m.map = texture(paper, back); m.needsUpdate = true }
  }

  pose({ fold, crouch, air, flap = 0 }: Pose) {
    const tilt = TENT * smooth(0, 0.4, fold), up = Math.sin(tilt), flat = Math.cos(tilt), { points, triangles, creases } = this.parts, down = crouch * 0.4
    for (const p of points.flat(2)) {
      const { sheet: [x, y], body, late, side } = p
      // Feet stay where they are, and everything else sinks and leans back a little.
      const high = body[1] / this.high, bx = body[0] + p.crouch[0] * crouch + p.air[0] * air - high * crouch * 9, by = body[1] * (1 - down) + p.crouch[1] * crouch + p.air[1] * air
      let bz = body[2] * (1 + crouch * 0.16) + p.crouch[2] * crouch + p.air[2] * air
      const wing = this.id === 'crane' && body[2] > 30 ? flap : 0, k = smooth(0.32 + late * 0.2, 0.8 + late * 0.2, fold)
      bz -= Math.abs(wing) * 8
      // Flat, it faces up with its top edge along x.
      p.now.set(lerp(y * SHEET, bx, k), lerp((WIDE / 2 - Math.abs(x)) * up * SHEET, Math.max(0, by + wing * 30), k), lerp(x * flat * SHEET, bz * side, k))
    }
    const move = (to: BufferGeometry, from: Point[]) => {
      const position = to.attributes.position as BufferAttribute
      from.forEach(({ now }, i) => position.setXYZ(i, now.x, now.y, now.z))
      position.needsUpdate = true
    }
    move(this.geometry, triangles); move(this.edges, creases)
    // A fresh sheet has no creases yet.
    this.lines.visible = fold > 0
    this.look(smooth(0.86, 1, fold))
  }
  /** Draws both eyes, on whichever way their faces are now turned. */
  private look(open: number) {
    const { eye } = FOLDS[this.id], position = this.eyes.attributes.position as BufferAttribute
    this.pupils.visible = !!eye && open > 0
    if (!eye || !open) return
    this.parts.points.forEach((half, i) => {
      const [p, q, r] = eye.on.map(key => { const [row, column] = key.split(',').map(Number); return half[row!]![column!]!.now })
      a.copy(q!).sub(p!); b.copy(r!).sub(p!)
      const at = c.copy(p!).addScaledVector(a, eye.at[0]).addScaledVector(b, eye.at[1]), out = b.cross(a).normalize().multiplyScalar(i ? -1 : 1)
      if (out.z * (i ? -1 : 1) < 0) out.negate()
      at.addScaledVector(out, 0.35); u.copy(a).normalize(); w.crossVectors(out, u)
      for (let k = 0; k < EYE; k++) {
        const n = (i * EYE + k) * 3, corner = (j: number) => { const t = j / EYE * Math.PI * 2; return a.copy(at).addScaledVector(u, Math.cos(t) * eye.size * open).addScaledVector(w, Math.sin(t) * eye.size * open) }
        position.setXYZ(n, at.x, at.y, at.z); corner(k); position.setXYZ(n + 1, a.x, a.y, a.z); corner(k + 1); position.setXYZ(n + 2, a.x, a.y, a.z)
      }
    })
    position.needsUpdate = true
  }
  dispose() {
    this.root.removeFromParent()
    this.geometry.dispose(); this.edges.dispose(); this.eyes.dispose(); this.lines.material.dispose(); this.pupils.material.dispose()
    for (const m of this.sides) { m.map?.dispose(); m.dispose() }
  }
}

/** Small pictures of every animal in one paper, for the chooser. They are drawn in a corner of the game's own canvas, just before the next frame covers them. */
export function portraits(renderer: WebGLRenderer, paper: PaperId, width = 132, height = 92) {
  const scene = new Scene(), camera = new PerspectiveCamera(20, width / height, 0.01, 5), sun = new DirectionalLight('#fff3da', 1.9), canvas = renderer.domElement
  sun.position.set(-0.6, 1.2, 1)
  scene.add(sun, new AmbientLight('#dfeaf5', 1.7))
  const ratio = renderer.getPixelRatio(), pictures = {} as Record<AnimalId, string>, full = canvas.clientHeight, alpha = renderer.getClearAlpha(), w = clamp(width, 1, canvas.clientWidth), h = clamp(height, 1, full)
  renderer.setClearAlpha(0); renderer.setScissorTest(true)
  for (const id of ANIMAL_IDS) {
    const view = new AnimalView(id, paper), { corners, size } = FOLDS[id], xs = corners.flat().map(p => p[0] * size), ys = corners.flat().map(p => p[1] * size), wide = Math.max(...xs) - Math.min(...xs), high = Math.max(...ys)
    view.pose({ fold: 1, crouch: 0, air: 0 })
    view.root.rotation.y = -0.5
    scene.add(view.root)
    const middle = high / 2000, back = Math.max(high * 1.28, wide * 0.8) / 1000 / (2 * Math.tan(Math.PI / 18)) + 0.02, x = (Math.max(...xs) + Math.min(...xs)) / 2000 * 0.88
    camera.position.set(x, middle + back * 0.3, back * 0.95); camera.lookAt(x, middle, 0)
    renderer.setViewport(0, 0, w, h); renderer.setScissor(0, 0, w, h)
    renderer.render(scene, camera)
    const copy = document.createElement('canvas')
    copy.width = w * ratio; copy.height = h * ratio
    copy.getContext('2d')!.drawImage(canvas, 0, canvas.height - copy.height, copy.width, copy.height, 0, 0, copy.width, copy.height)
    pictures[id] = copy.toDataURL()
    view.dispose()
  }
  renderer.setClearAlpha(alpha); renderer.setScissorTest(false)
  renderer.setViewport(0, 0, canvas.clientWidth, full)
  return pictures
}
