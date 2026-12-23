// Draws public/assets/ui/logo.svg and brand/icon.svg from the same crane: node brand/make.mjs
import { writeFileSync } from 'node:fs'
const CREAM = '#fff8e8', PAGE = '#8a531f'
const line = (...p) => 'M' + p.map(([x, y]) => `${+x.toFixed(1)} ${+y.toFixed(1)}`).join('L')
/** Moves, scales and turns a drawing's points. */
const at = (x, y, k = 1, turn = 0) => (...p) => p.map(([a, b]) => [x + (a * Math.cos(turn) - b * Math.sin(turn)) * k, y + (a * Math.sin(turn) + b * Math.cos(turn)) * k])
// Letters folded out of one long strip, on a grid from 0 to 1, as in Whoosh and Crumple Zone.
const LETTERS = {
  P: [62, [[0, 1], [0, 0], [0.7, 0], [1, 0.3], [0.7, 0.6], [0, 0.6]]],
  A: [84, [[0, 1], [0.5, 0], [1, 1]], [[0.12, 0.76], [0.78, 0.56]]],
  E: [56, [[1, 0], [0, 0], [0, 1], [1, 1]], [[0, 0.5], [0.82, 0.5]]],
  R: [66, [[0, 1], [0, 0], [0.7, 0], [1, 0.26], [0.7, 0.54], [0, 0.54]], [[0.46, 0.54], [1, 1]]],
  Z: [66, [[0, 0], [1, 0], [0, 1], [1, 1]]],
  O: [72, [[0.3, 0], [0.7, 0], [1, 0.28], [1, 0.72], [0.7, 1], [0.3, 1], [0, 0.72], [0, 0.28], [0.3, 0]]],
}
/** A word that fills a width exactly. */
const word = (text, x, y, wide, high, gap) => {
  const k = (wide - gap * (text.length - 1)) / [...text].reduce((n, c) => n + LETTERS[c][0], 0)
  return [...text].map(c => { const [w, ...lines] = LETTERS[c], d = lines.map(l => line(...l.map(([a, b]) => [x + a * w * k, y + b * high]))).join(''); x += w * k + gap; return d }).join('')
}
/** An origami crane, about 200 wide: the tail, the body, the neck and the head, and two wings. */
const crane = place => line(...place([-100, -28], [-6, 74], [-26, 16], [-100, -28])) + line(...place([-6, 74], [32, 18], [88, -52], [-6, 74])) + line(...place([88, -52], [122, -22], [76, -36]))
  + line(...place([-26, 16], [-34, -96], [32, 18])) + line(...place([-34, -96], [-6, 74])) + line(...place([4, -30], [46, -92], [32, 18]))
const WIDE = 824, HIGH = 392
const letters = word('PAPER', 22, 134, 520, 104, 26) + word('ZOO', 22, 266, 520, 104, 40)
const mark = crane(at(690, 268, 1.02))
// The way it hopped: over the words, one stack at a time.
const trail = 'M36 96C70 10 150 10 184 96C222 -4 318 -4 356 96C400 -14 578 -20 656 130'
const icon = crane(at(244, 280, 1.95))
writeFileSync(new URL('../public/assets/ui/logo.svg', import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDE} ${HIGH}" width="${WIDE}" height="${HIGH}"><g fill="none" stroke="${CREAM}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"><path d="${letters}"/><path stroke-width="8" d="${mark}"/><path d="${trail}" stroke-dasharray="1 24"/></g></svg>\n`)
writeFileSync(new URL('icon.svg', import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><path fill="${PAGE}" d="M0 0h512v512H0z"/><path fill="none" stroke="${CREAM}" stroke-width="22" stroke-linecap="round" stroke-linejoin="round" d="${icon}"/></svg>\n`)
