import assert from 'node:assert/strict'
import { after, describe, test } from 'node:test'
import { modules } from './harness.mjs'

const { server, result: [{ ANIMALS, ANIMAL_IDS }, { along, arc, press, reach }, { next, on, size, start, ATLAS }, { NEAT, Play, STEP }, { mulberry32 }] } = await modules(['sim/Animals', 'sim/Hop', 'sim/Stacks', 'sim/Play', 'sim/Noise'])
after(() => server.close())
const types = play => play.read().map(h => h.type)
/** Presses for some seconds, lets go, and waits until it's ready again. Returns what happened. */
const hop = (play, held, inspect = () => {}) => {
  play.read(); play.press(); play.held = held; play.release()
  let steps = 0
  do { play.step(); inspect(play); assert.ok(++steps < 3 / STEP, 'it never ended') } while (play.phase !== 'ready')
  return types(play)
}
const perfect = play => press(play.animal, play.aim.far)

describe('the press', () => {
  for (const id of ANIMAL_IDS) test(`${id}: longer goes further, evenly, up to a limit`, () => {
    const a = ANIMALS[id], step = reach(a, 0.1) - reach(a, 0)
    assert.ok(step > 0)
    for (let t = 0; t + 0.1 <= a.full; t += 0.1) assert.ok(Math.abs(reach(a, t + 0.1) - reach(a, t) - step) < 1e-9)
    assert.ok(Math.abs(reach(a, a.full) - a.far) < 1e-9); assert.equal(reach(a, a.full * 3), reach(a, a.full))
    for (const far of [a.near * 1.2, 0.4, a.far * 0.9]) assert.ok(Math.abs(reach(a, press(a, far)) * (1 + a.slide) - far) < 1e-9)
  })
  test('the same press always goes the same way, whatever the height of the next stack', () => {
    const a = ANIMALS.frog
    for (const rise of [-0.07, 0, 0.07]) { const h = arc(a, 0.4, rise), end = along(h, h.up + h.down); assert.ok(Math.abs(end.gone - 0.4) < 1e-9 && Math.abs(end.high - rise) < 1e-9) }
  })
  test('changing your mind leaves it where it was', () => {
    const play = new Play(ANIMALS.fox, 0, mulberry32(1)), before = { ...play.at }
    play.press(); for (let i = 0; i < 20; i++) play.step(); assert.ok(play.pressed > 0.3); play.cancel(); play.release()
    for (let i = 0; i < 60; i++) play.step()
    assert.deepEqual(play.at, before); assert.equal(play.phase, 'ready'); assert.equal(play.row, 0)
  })
  test('pressing in the air starts the next press as it lands', () => {
    const play = new Play(ANIMALS.frog, 0, mulberry32(1))
    play.press(); play.held = perfect(play); play.release(); play.step(); play.press()
    while (play.phase === 'hopping') play.step()
    assert.equal(play.phase, 'pressed'); assert.ok(play.held < 0.02); assert.equal(play.row, 1)
  })
})

describe('the stacks', () => {
  for (const id of ANIMAL_IDS) test(`${id} can reach every one from anywhere on the one before`, () => {
    const a = ANIMALS[id], random = mulberry32(7)
    for (let run = 0; run < 40; run++) for (let row = 0, last = start(); row < 60; row++) {
      const s = next(a, last, row, random), gap = Math.hypot(s.x - last.x, s.z - last.z)
      // Standing at either edge of the last one, some press reaches this one.
      for (const back of [-1, 1]) { const far = gap + back * last.half; assert.ok(a.near * (1 + a.slide) <= far + s.half && a.far * (1 + a.slide) >= far - s.half * 0.5, `${far.toFixed(2)} m, row ${row}`) }
      assert.ok(gap - last.half - s.half > 0.03, `only ${gap - last.half - s.half} m between them`)
      assert.ok(Math.abs(s.z) < 0.15 && s.x > last.x && Math.abs(s.top - last.top) <= 0.0701 && s.top > 0.015, `${s.top} after ${last.top}`)
      assert.ok(Math.abs(s.books.at(-1).wide / 2 - s.half) < 1e-9 && s.books.length < 14)
      last = s
    }
  })
  test('they shrink and spread out until the twentieth', () => {
    const mean = row => { const random = mulberry32(2); let half = 0, gap = 0; for (let i = 0; i < 2000; i++) { const s = size(ANIMALS.frog, row, random); half += s.half / 2000; gap += s.gap / 2000 } return { half, gap } }
    assert.ok(mean(0).half > mean(10).half && mean(10).half > mean(20).half); assert.ok(mean(0).gap < mean(10).gap && mean(10).gap < mean(20).gap)
    assert.deepEqual(mean(20), mean(50))
  })
  test('there is a new part of the library every ten or so', () => {
    const random = mulberry32(3), seen = []
    for (let run = 0; run < 50; run++) { let s = start(), n = 0; while (s.x < 40) { const was = s.part; s = next(ANIMALS.frog, s, 20, random); n++; if (s.part !== was) { seen.push([was, n]); n = 0 } } }
    assert.deepEqual(seen.slice(0, 5).map(([was]) => was), ['picture', 'encyclopaedia', 'atlas', 'desk', 'picture']); assert.ok(seen.every(([, n]) => n >= 6 && n <= 16), `${seen.map(([, n]) => n)}`)
  })
})

describe('landing', () => {
  for (const id of ANIMAL_IDS) test(`${id}: the middle is neat, both edges hold, and just past them is a miss`, () => {
    for (const [where, expect] of [[0, 'neat'], [-0.9, 'land'], [0.9, 'land'], ['-grip', 'edge'], ['+grip', 'edge'], ['-off', 'short'], ['+off', 'long']]) {
      const play = new Play(ANIMALS[id], 0, mulberry32(4)), { half } = play.next, { grip } = play.animal, side = String(where)[0] === '-' ? -1 : 1
      const off = typeof where === 'number' ? where * half : side * (half + (where.endsWith('grip') ? grip * 0.8 : grip + 0.004)), target = play.next
      const said = hop(play, press(play.animal, play.aim.far + off))
      assert.ok(said.includes(expect), `${where}: ${said}`)
      if (expect === 'short' || expect === 'long') { assert.equal(play.row, 0); assert.ok(play.here !== target); assert.deepEqual([play.at.x, play.at.z], [0, 0]); assert.equal(play.next, target, 'the same hop again') }
      else { assert.equal(play.row, 1); assert.equal(play.here, target); assert.ok(Math.abs(on(target, play.at.x, play.at.z).along) <= half); assert.equal(said.includes('neat'), Math.abs(off) <= NEAT) }
    }
  })
  test('a tiny hop on the atlas is neither a landing nor a miss', () => {
    const play = new Play(ANIMALS.cat, 0, mulberry32(4)), said = hop(play, 0)
    assert.ok(said.includes('same')); assert.equal(play.row, 0); assert.ok(play.at.x > 0.05 && play.at.x < ATLAS.half); assert.equal(play.at.y, ATLAS.high)
  })
  test('a best is only ever raised', () => {
    const play = new Play(ANIMALS.frog, 2, mulberry32(4))
    for (let i = 0; i < 2; i++) hop(play, perfect(play)); assert.equal(play.best, 2)
    hop(play, perfect(play)); assert.equal(play.best, 3)
    hop(play, press(play.animal, play.aim.far - play.next.half - 0.05)); assert.equal(play.row, 0); assert.equal(play.best, 3)
  })
})

test('ten thousand random presses all end, outside the stacks, with real numbers', () => {
  const random = mulberry32(11)
  let skips = 0
  for (const id of ANIMAL_IDS) {
    let play = new Play(ANIMALS[id], 0, random)
    for (let i = 0; i < 1700; i++) {
      const good = random() < 0.6, held = good ? perfect(play) + (random() - 0.5) * 0.08 : random() * play.animal.full * 1.2
      const said = hop(play, held, ({ at, stacks, phase }) => {
        assert.ok([at.x, at.y, at.z].every(Number.isFinite) && at.y >= 0)
        if (phase === 'lying' || phase === 'falling') for (const s of stacks) { const p = on(s, at.x, at.z); assert.ok(at.y >= s.top - 1e-9 || Math.abs(p.along) >= s.half - 1e-6 || Math.abs(p.across) >= s.deep - 1e-6, `${id} is inside a stack`) }
      })
      skips += said.includes('skip')
      const { here, at } = play, p = on(here, at.x, at.z)
      assert.ok(at.y === here.top && Math.abs(p.along) <= here.half && Math.abs(p.across) <= here.deep); assert.ok(play.stacks.length <= 6)
    }
  }
  assert.ok(skips > 0, 'nobody ever skipped one')
})

// How well people judge a press is a guess, so this is for comparing the animals and not for predicting scores.
const casual = (play, random) => { const n = () => Math.sqrt(-2 * Math.log(random() || 1e-9)) * Math.cos(2 * Math.PI * random()); return Math.max(0, press(play.animal, play.aim.far * (1 + n() * 0.08)) + n() * 0.045) }
describe('a casual player', () => {
  for (const id of ANIMAL_IDS) test(`${id}: lands on the first stack at least 95% of the time, and on the 20th at least 65%`, t => {
    const random = mulberry32(5), rate = row => { let ok = 0; for (let i = 0; i < 1500; i++) { const play = new Play(ANIMALS[id], 0, random, row); if (row) hop(play, perfect(play)); const from = play.row; hop(play, casual(play, random)); ok += play.row > from } return ok / 1500 }
    const first = rate(0), last = rate(19)
    t.diagnostic(`${id} ${(first * 100).toFixed(0)}% ${(last * 100).toFixed(0)}%`)
    assert.ok(first >= 0.95 && last >= 0.65, `${first} ${last}`)
  })
})
