import { expect, test } from 'vitest'
import { seededRandom } from '../../src/random.ts'
import { LANES, ROWS, createGame, createKuji, endOf, isHidden, isHit, missesAt, parseGame, pathFrom, pathLength, pathUntil } from './kuji.ts'
import type { Bar } from './kuji.ts'

const lanes = Array.from({ length: LANES }, (_, i) => i)

test('どの縦線も別々の所に着き、同じ段の横線はつながらない', () => {
  const random = seededRandom()
  for (let i = 0; i < 500; i++) {
    const kuji = createKuji(2, random)
    expect(lanes.map((lane) => endOf(kuji, lane)).toSorted()).toEqual(lanes)
    expect(lanes.filter((lane) => isHit(kuji, lane))).toHaveLength(3)
    const touching = kuji.bars.filter((a) => kuji.bars.some((b) => a !== b && a.row === b.row && Math.abs(a.gap - b.gap) <= 1))
    expect(touching).toEqual([])
  }
})

test('どこを選んでも、どこへ着くかは同じ確率になる', () => {
  const random = seededRandom()
  const TRIES = 10_000
  const arrived = lanes.map(() => lanes.map(() => 0))
  for (let i = 0; i < TRIES; i++) {
    const kuji = createKuji(1, random)
    for (const lane of lanes) arrived[lane][endOf(kuji, lane)]++
  }
  const expected = TRIES / LANES
  for (const count of arrived.flat()) expect(Math.abs(count - expected)).toBeLessThan(5 * Math.sqrt(expected))
})

test('見えている線を読んで選んでも、当たりやすくならない', () => {
  const random = seededRandom()
  const TRIES = 10_000
  let hits = 0
  for (let i = 0; i < TRIES; i++) {
    const kuji = createKuji(LANES - 1, random)
    const seen = { ...kuji, bars: kuji.bars.filter((bar) => !isHidden(bar)) }
    if (isHit(kuji, lanes.find((lane) => isHit(seen, lane))!)) hits++
  }
  const expected = TRIES / LANES
  expect(Math.abs(hits - expected)).toBeLessThan(4 * Math.sqrt(expected))
})

test('はずれは2回当てるごとに増え、当たりは1つは残る', () => {
  expect([0, 1, 2, 3, 4, 5, 6, 7, 50].map(missesAt)).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 4])
})

test('道は下へだけ進み、横線を渡るたびに1本隣へ移る', () => {
  const random = seededRandom()
  for (let i = 0; i < 200; i++) {
    const kuji = createKuji(1, random)
    for (const lane of lanes) {
      const points = pathFrom(kuji, lane)
      for (const [k, to] of points.slice(1).entries()) {
        if (k % 2 === 0) {
          expect(to.x).toBe(points[k].x)
          expect(to.y).toBeGreaterThan(points[k].y)
        } else expect(Math.abs(to.x - points[k].x)).toBe(1)
      }
    }
  }
})

test('道の途中までは、進んだ長さで決まる', () => {
  const bars: Bar[] = [{ gap: 0, row: 3, tilt: [0, 0] }]
  const points = pathFrom({ bars }, 0)
  expect(points.at(-1)).toEqual({ x: 1, y: ROWS })
  expect(pathUntil(points, 0)).toEqual([points[0], points[0]])
  expect(pathUntil(points, 2).at(-1)!.y).toBeCloseTo(1)
  expect(pathUntil(points, pathLength(points) + 1)).toEqual(points)
})

test('途中のゲームは読み直せ、壊れた値は使わない', () => {
  const game = createGame(3, seededRandom())
  for (const saved of [game, { ...game, picked: 2, phase: 'moving' }, { ...game, picked: 0, phase: 'over' }]) {
    expect(parseGame(JSON.stringify(saved))).toEqual(saved)
  }
  const { kuji } = game
  for (const broken of [
    { ...game, picked: 1 },
    { ...game, phase: 'over' },
    { ...game, streak: 0 },
    { ...game, kuji: { ...kuji, hits: [true] } },
    { ...game, kuji: { ...kuji, bars: [{ gap: 4, row: 1, tilt: [0, 0] }] } },
    { people: 4, bars: [], order: [0, 1, 2, 3], done: [] },
    5,
    null,
  ]) {
    expect(parseGame(JSON.stringify(broken)), JSON.stringify(broken)).toBeNull()
  }
  for (const broken of [null, '', '{']) expect(parseGame(broken)).toBeNull()
})
