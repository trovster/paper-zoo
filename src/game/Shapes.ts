import { BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, IcosahedronGeometry, Matrix4, Mesh, MeshLambertMaterial, Vector3 } from 'three'
import type { Material } from 'three'

export type Vec = readonly [number, number, number]
/** From and to, along x, y and z. */
export type Box = readonly [number, number, number, number, number, number]

/** Whoosh's school again, in its library. */
export const C = {
  boards: ['#d9a15c', '#d49a54', '#dda765', '#cf944f'], edge: '#b57b46', mint: '#a9d8c4', brick: '#c96f55', cream: '#f3ead2', woodLight: '#c98d54', shelf: '#8a5a30', shelfDark: '#6b4322', back: '#4e3018', carpet: '#7d3f3a', pages: '#f4ead0', label: '#f6e3ae', gold: '#e3b45a',
  leather: '#8a531f', leatherDark: '#74431a', pad: '#6c3f1a', steel: '#6f9d93', white: '#fbf7ea', dark: '#24333a', slate: '#33454d', red: '#d4553f', leaf: '#4f9a63', lamp: '#2f7d5b', blue: '#3f8fc4', yellow: '#f2c14b', orange: '#ef7f3f', brass: '#cf9f4a',
}
/** Book covers. */
export const COVERS = ['#c8503c', '#3f7fae', '#e0a63a', '#4c8f62', '#7b5a94', '#d9773a', '#2f6673', '#b5475f', '#e6d5ac']
/** Where the far end of the shelves goes. */
export const DUSK = '#4e3018'

const point = new Vector3()
/** Collects flat-coloured shapes into one mesh. */
export class Shapes {
  private at: number[] = []
  private paint: number[] = []
  private map: number[] = []
  private colour = new Color()
  /** Moves everything that's added while it's set. */
  place?: Matrix4
  /** A triangle or a four-sided face, anticlockwise from the front. */
  face(colour: string, ...p: Vec[]) {
    this.colour.set(colour)
    for (let i = 1; i + 1 < p.length; i++) for (const v of [p[0]!, p[i]!, p[i + 1]!]) { this.at.push(...(this.place ? point.set(...v).applyMatrix4(this.place).toArray() : v)); this.paint.push(this.colour.r, this.colour.g, this.colour.b) }
    return this
  }
  /** A four-sided face with a picture on it, from the bottom left. `from` and `to` are the picture's corners in the texture. */
  picture([u0, v0, u1, v1]: readonly [number, number, number, number], a: Vec, b: Vec, c: Vec, d: Vec) {
    this.fill(); this.face('#ffffff', a, b, c, d)
    this.map.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1)
    return this
  }
  /** Everything else is the plain white corner of the texture. */
  private fill() { while (this.map.length < this.at.length / 3 * 2) this.map.push(0.998, 0.002) }
  box([a, b, c, d, e, f]: Box, colour: string, top = colour) {
    return this.face(colour, [b, c, f], [b, c, e], [b, d, e], [b, d, f]).face(colour, [a, c, e], [a, c, f], [a, d, f], [a, d, e])
      .face(top, [a, d, f], [b, d, f], [b, d, e], [a, d, e]).face(colour, [a, c, e], [b, c, e], [b, c, f], [a, c, f])
      .face(colour, [a, c, f], [b, c, f], [b, d, f], [a, d, f]).face(colour, [b, c, e], [a, c, e], [a, d, e], [b, d, e])
  }
  /** A straight bar between two points. */
  bar(from: Vec, to: Vec, thick: number, colour: string) {
    const a = new Vector3(...from), b = new Vector3(...to), along = b.clone().sub(a), length = along.length()
    const box = new BoxGeometry(thick, thick, length)
    box.applyMatrix4(new Matrix4().lookAt(b, a, Math.abs(along.y) > length * 0.99 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0)).setPosition(a.add(b).multiplyScalar(0.5)))
    return this.add(box, colour)
  }
  add(shape: BufferGeometry, colour: string) {
    if (this.place) shape.applyMatrix4(this.place)
    const geometry = shape.index ? shape.toNonIndexed() : shape, position = geometry.attributes.position!
    this.colour.set(colour)
    for (let i = 0; i < position.count; i++) { this.at.push(position.getX(i), position.getY(i), position.getZ(i)); this.paint.push(this.colour.r, this.colour.g, this.colour.b) }
    shape.dispose(); geometry.dispose()
    return this
  }
  /** An upright cylinder or cone. */
  drum([x, y, z]: Vec, low: number, top: number, high: number, colour: string, sides = 12) { return this.add(new CylinderGeometry(top, low, high, sides).translate(x, y + high / 2, z), colour) }
  ball([x, y, z]: Vec, r: number, colour: string) { return this.add(new IcosahedronGeometry(r, 1).translate(x, y, z), colour) }
  mesh(material: Material) {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.at), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(this.paint), 3))
    this.fill(); g.setAttribute('uv', new BufferAttribute(new Float32Array(this.map), 2))
    g.computeVertexNormals()
    return new Mesh(g, material)
  }
}
export const low = (options = {}) => new MeshLambertMaterial({ vertexColors: true, flatShading: true, ...options })
