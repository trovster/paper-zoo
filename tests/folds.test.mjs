import assert from 'node:assert/strict'
import { after, describe, test } from 'node:test'
import { modules } from './harness.mjs'

const { server, result: [{ ANIMAL_IDS }, { COLUMNS, FOLDS, LONG, WIDE }] } = await modules(['sim/Animals', 'sim/Folds'])
after(() => server.close())

describe('the paper', () => {
  test('all of the sheet is used', () => { assert.equal(COLUMNS[0], 0); assert.equal(COLUMNS.at(-1), WIDE / 2) })
  for (const id of ANIMAL_IDS) test(`${id} is one sheet, closed down the middle, standing on its feet`, () => {
    const { rows, corners, crouch, air, eye, size } = FOLDS[id], all = corners.flat()
    assert.equal(rows[0], 0); assert.equal(rows.at(-1), LONG); assert.deepEqual([...rows].sort((a, b) => a - b), [...rows]); assert.equal(corners.length, rows.length)
    for (const [middle] of corners) assert.equal(middle[2], 0)
    assert.ok(all.every(([, y, z]) => y >= 0 && z >= 0) && all.some(([, y]) => y === 0))
    // The narrowest book is 7 cm wide, and it stands on that.
    const feet = all.filter(([, y]) => y === 0).map(([x, , z]) => [x * size, z * size])
    if (id !== 'kangaroo') assert.ok(feet.every(([x, z]) => Math.abs(x) <= 35 && z <= 48), `${feet}`) // Its tail hangs off the back.
    const long = (Math.max(...all.map(c => c[0])) - Math.min(...all.map(c => c[0]))) * size
    assert.ok(long > 60 && long < 125, `${long} mm long`)
    for (const key of [...Object.keys(crouch), ...Object.keys(air), ...(eye?.on ?? [])]) { const [row, column] = key.split(',').map(Number); assert.ok(corners[row]?.[column], key) }
  })
})
