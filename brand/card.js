// The scene on the social card: a paper frog in mid-hop between two stacks of library books, with a rabbit and a crane looking on. y is 0 on the table. One unit is 10 cm.
import '@fontsource/outfit/latin-600.css'
import { description } from '../package.json'
import { C, Shapes, random, shaft, show, trail, turned } from './kit.js'

document.querySelector('p').textContent = description
const eye = [-1.9, 3.9, 8.6], s = new Shapes(), back = new Shapes(), next = random(21), COVERS = ['#c8503c', '#3f7fae', '#e0a63a', '#4c8f62', '#7b5a94', '#d9773a', '#2f6673', '#b5475f', '#e6d5ac']
// The table, and shelves of books behind it, in shadow so that the lettering shows up.
for (let i = 0; i < 12; i++) s.face(C.boards[i % 4], [-24, 0, 5 - i * 1.1], [30, 0, 5 - i * 1.1], [30, 0, 3.9 - i * 1.1], [-24, 0, 3.9 - i * 1.1])
s.box([-20, 22, -0.4, 0, -8.3, -8.2], C.woodDark)
const SPINES = ['#8f4334', '#34607d', '#a2782f', '#3d6b4b', '#5c4570', '#9a5630', '#28505a', '#823a49', '#a89a78'], z = -13
back.box([-28, 38, -9, 20, z - 3, z - 2.9], '#4e3018')
for (let shelf = 0; shelf < 6; shelf++) {
  const y = shelf * 3.5 - 7.4
  back.box([-28, 38, y - 0.3, y, z - 3, z], '#7a4e28')
  for (let x = -26 + next() * 0.4; x < 36;) {
    const wide = 0.32 + next() * 0.5, high = 2 + next() * 0.95, lean = next() < 0.07 ? 0.3 : 0, deep = z - 0.2 - next() * 0.4, colour = SPINES[Math.floor(next() * 9)]
    if (next() < 0.045 || shelf < 2) { x += 0.9; continue }
    back.face(colour, [x, y, deep], [x + wide, y, deep], [x + wide + lean, y + high, deep], [x + lean, y + high, deep]).face('#cdbf9c', [x + lean, y + high, deep], [x + wide + lean, y + high, deep], [x + wide + lean, y + high, deep - 2], [x + lean, y + high, deep - 2])
    if (next() < 0.7) back.face('#d9c489', [x + 0.05, y + high * 0.68, deep + 0.01], [x + wide - 0.05, y + high * 0.68, deep + 0.01], [x + wide - 0.05, y + high * 0.78, deep + 0.01], [x + 0.05, y + high * 0.78, deep + 0.01])
    x += wide + lean + 0.02
  }
}
for (let x = -22; x < 38; x += 8.6) back.box([x, x + 0.4, -9, 20, z - 3, z + 0.1], '#6b4322')

/** A stack of books, each with a cover, pages and a spine towards you. Returns the height of the top one. */
const stack = (x, z0, books) => books.reduce((y, [wide, deep, thick, colour, turn]) => {
  const m = new Shapes(), dark = COVERS[colour]
  m.box([-wide / 2, wide / 2, 0, 0.05, -deep / 2, deep / 2], dark).box([-wide / 2, wide / 2, thick - 0.05, thick, -deep / 2, deep / 2], dark).box([-wide / 2 + 0.05, wide / 2 - 0.05, 0.05, thick - 0.05, -deep / 2 + 0.05, deep / 2 - 0.02], '#f4ead0').box([-wide / 2, wide / 2, 0, thick, deep / 2 - 0.04, deep / 2 + 0.03], dark)
  m.box([-wide * 0.28, wide * 0.2, thick * 0.36, thick * 0.64, deep / 2 + 0.03, deep / 2 + 0.034], '#f6e3ae').box([wide * 0.34, wide * 0.38, 0, thick, deep / 2 + 0.03, deep / 2 + 0.035], '#f6e3ae')
  meshes.push(turned(m.mesh(), [x, y, z0], 0, turn)); return y + thick
}, 0)
const meshes = []
const one = stack(1.72, 1.05, [[2.5, 1.75, 0.42, 1, 0.1], [2.2, 1.6, 0.34, 0, -0.08], [2.05, 1.5, 0.4, 2, 0.12]])
const two = stack(5.85, 0.4, [[2.6, 1.8, 0.46, 3, -0.06], [2.3, 1.7, 0.4, 5, 0.1], [2.35, 1.6, 0.36, 4, -0.12], [2.05, 1.5, 0.42, 6, 0.05]])
const three = stack(4.9, -3.4, [[2.6, 1.8, 0.5, 7, 0.08], [2.4, 1.7, 0.44, 1, -0.1], [2.3, 1.7, 0.4, 2, 0.04]])
const four = stack(9.3, -2.6, [[2.6, 1.8, 0.5, 6, -0.08], [2.4, 1.7, 0.44, 0, 0.1], [2.5, 1.7, 0.44, 5, -0.04], [2.3, 1.6, 0.4, 1, 0.12], [2.2, 1.6, 0.42, 7, -0.1], [2.1, 1.5, 0.36, 2, 0.06]])

// The animals face right, in centimetres.
const both = draw => { draw(1); draw(-1) }
const frog = () => {
  const g = new Shapes(), a = '#6cc487', b = '#4fa86d', c = '#8ad6a0', w = '#fbf6e4'
  both(n => {
    g.face(a, [4.6, 1.7, 0], [1.6, 3.1, 0], [1.2, 1.5, 2.3 * n]).face(b, [4.6, 1.7, 0], [1.2, 1.5, 2.3 * n], [0.6, 0.8, 0]).face(c, [1.6, 3.1, 0], [1.2, 1.5, 2.3 * n], [-2.8, 0.9, 1.9 * n], [-2.6, 2, 0]).face(b, [-2.6, 2, 0], [-2.8, 0.9, 1.9 * n], [-3.9, 0.9, 0])
    g.face(b, [1.7, 1.4, 1.9 * n], [3.6, -0.7, 3.3 * n], [0.4, 1.1, 1.9 * n]).face(a, [3.6, -0.7, 3.3 * n], [4.8, -0.9, 3.1 * n], [3.3, -0.2, 2.7 * n])
    g.face(c, [-1.6, 1.3, 1.6 * n], [-5, 1.5, 3.5 * n], [-3.1, 0.7, 1.2 * n]).face(a, [-5, 1.5, 3.5 * n], [-7.4, -1.3, 2.9 * n], [-4.2, 0.6, 2.7 * n]).face(b, [-7.4, -1.3, 2.9 * n], [-8.9, -1.7, 3.7 * n], [-8, -1.2, 2.3 * n])
    g.face(w, [2.5, 2.5, 0.55 * n], [1.5, 3.7, 0.95 * n], [1.2, 2.6, 1.15 * n]).ball([2.02, 3.02, 1.0 * n], 0.24, '#24333a')
  })
  return g.mesh()
}
const rabbit = () => {
  const g = new Shapes(), a = '#f7b7c6', b = '#e895aa', c = '#fbd3dc', w = '#fffaf0'
  both(n => {
    g.face(a, [-3, 0, 1.7 * n], [-1.8, 3.6, 0], [2, 0, 1.4 * n]).face(c, [-1.8, 3.6, 0], [1.6, 3.4, 0], [2, 0, 1.4 * n]).face(b, [-3, 0, 1.7 * n], [-1.8, 3.6, 0], [-3.4, 0.6, 0]).face(b, [1.6, 3.4, 0], [2, 0, 1.4 * n], [2.5, 0, 0])
    g.face(a, [4.3, 3.5, 0], [1.7, 5.5, 0], [1.7, 3.5, 1.3 * n]).face(b, [4.3, 3.5, 0], [1.7, 3.5, 1.3 * n], [1.6, 2.9, 0]).face(c, [1.7, 5.5, 0], [1.7, 3.5, 1.3 * n], [0.3, 4, 0])
    g.face(c, [1.7, 5.4, 0.15 * n], [-0.6, 9.6, 1.5 * n], [0.4, 4.9, 1.2 * n]).face(w, [1.75, 5.5, 0.3 * n], [-0.2, 8.6, 1.3 * n], [0.95, 5.2, 0.95 * n]).ball([2.75, 4.15, 0.72 * n], 0.2, '#24333a')
  })
  return g.face(w, [-3.2, 0.5, 0], [-4.5, 1.7, 0.7], [-4.3, 1.9, -0.6]).mesh()
}
const crane = () => {
  const g = new Shapes(), a = '#fdf7e6', b = '#eadfc4', c = '#fffdf5'
  both(n => {
    g.face(a, [0, 0, 0], [1.7, 2.2, 0.75 * n], [-1.7, 2.2, 0.75 * n]).face(b, [0, 0, 0], [1.7, 2.2, 0.75 * n], [4.7, 6.6, 0]).face(b, [0, 0, 0], [-1.7, 2.2, 0.75 * n], [-5.4, 5.6, 0]).face(c, [1.7, 2.2, 0.75 * n], [4.7, 6.6, 0], [1.2, 2.5, 0]).face(c, [-1.7, 2.2, 0.75 * n], [-5.4, 5.6, 0], [-1.2, 2.5, 0])
    g.face(a, [4.7, 6.6, 0], [6.6, 5.4, 0], [4.1, 5.6, 0.25 * n]).face(c, [1.6, 2.2, 0.7 * n], [0.2, 4.6, 3 * n], [-1.6, 2.2, 0.7 * n]).face(b, [1.6, 2.2, 0.7 * n], [-0.6, 6.2, 6.2 * n], [0.2, 4.6, 3 * n]).face(a, [-1.6, 2.2, 0.7 * n], [-0.6, 6.2, 6.2 * n], [0.2, 4.6, 3 * n])
    g.face(a, [0, 2.2, 0], [1.7, 2.2, 0.75 * n], [0, 3.4, 0]).face(b, [0, 2.2, 0], [-1.7, 2.2, 0.75 * n], [0, 3.4, 0])
  })
  return g.mesh()
}
const from = [2.05, one, 1.05], to = [5.7, two, 0.4], hop = t => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t + 10.4 * t * (1 - t), from[2] + (to[2] - from[2]) * t]
meshes.push(turned(frog(), hop(0.5), 0.5, -0.12, 0.06, 0.215), turned(rabbit(), [4.9, three, -3.4], 0, -0.4, 0, 0.23), turned(crane(), [9.15, four, -2.6], 0, Math.PI - 0.5, 0, 0.23))

show({
  add: [s.mesh(), back.mesh({ shadow: false, color: '#c4c4c4' }), ...meshes, trail(Array.from({ length: 50 }, (_, i) => hop(i / 49 * 0.4)), eye), shaft('#ffdf9e', 0.05, [[1, 12, -12], [5, 12, -12], [9, 0, 3], [4, 0, 3]], [[7, 12, -12], [10, 12, -12], [14, 0, 3], [11, 0, 3]])],
  eye, look: [0.5, 2.05, 0], fov: 40, sky: '#4e3018', sun: { from: [-3, 12, 9], at: [3, 0, -1], wide: 13 }, air: ['#fff3dc', '#b98552', 1.9],
})
