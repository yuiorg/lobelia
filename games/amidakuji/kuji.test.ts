import { describe, expect, test } from 'vitest'
import { seededRandom } from '../../src/random.ts'
import { MAX_PEOPLE, MIN_PEOPLE, ROWS, createRound, parseRound, pathFrom, pathLength, pathUntil, resultOf, toggleBar } from './kuji.ts'
import type { Bar, Round } from './kuji.ts'
import { initialSetup, isHit, parseSetup, resultText } from './setup.ts'

const counts = Array.from({ length: MAX_PEOPLE - MIN_PEOPLE + 1 }, (_, i) => i + MIN_PEOPLE)
const lanes = (people: number) => Array.from({ length: people }, (_, i) => i)
const ends = (round: Round) => lanes(round.people).map((lane) => pathFrom(round, lane).at(-1)!.x)

/** 同じ高さで隣の横線とつながると、どちらへ進むのかわからなくなる。 */
const clashes = (bars: readonly Bar[]) =>
  bars.filter((a) => bars.some((b) => a !== b && a.row === b.row && Math.abs(a.gap - b.gap) <= 1))

describe.each(counts)('%i人', (people) => {
  test('全員が別々の結果に着き、横線はつながらない', () => {
    const random = seededRandom()
    for (let i = 0; i < 300; i++) {
      const round = createRound(people, random)
      expect(lanes(people).map((lane) => resultOf(round, lane)).toSorted()).toEqual(lanes(people))
      expect(clashes(round.bars)).toEqual([])
    }
  })

  test('どこを選んでも、どこへ着くかは同じ確率になる', () => {
    const random = seededRandom()
    const TRIES = 8000
    const arrived = lanes(people).map(() => lanes(people).map(() => 0))
    for (let i = 0; i < TRIES; i++) ends(createRound(people, random)).forEach((end, lane) => arrived[lane][end]++)
    const expected = TRIES / people
    for (const count of arrived.flat()) expect(Math.abs(count - expected)).toBeLessThan(5 * Math.sqrt(expected))
  })

  test('線を足しても、全員が別々の結果に着く', () => {
    const random = seededRandom()
    for (let i = 0; i < 100; i++) {
      const round = createRound(people, random)
      for (let j = 0; j < 12; j++) {
        round.bars = toggleBar(round.bars, Math.floor(random() * (people - 1)), random() * ROWS, random) ?? round.bars
      }
      expect(clashes(round.bars)).toEqual([])
      expect(ends(round).toSorted()).toEqual(lanes(people))
    }
  })
})

test('道は下へだけ進み、横線を渡るたびに1本隣へ移る', () => {
  const random = seededRandom()
  for (let i = 0; i < 200; i++) {
    const round = createRound(8, random)
    for (let j = 0; j < 8; j++) round.bars = toggleBar(round.bars, j % 7, random() * ROWS, random) ?? round.bars
    for (const lane of lanes(8)) {
      const points = pathFrom(round, lane)
      for (const [k, to] of points.slice(1).entries()) {
        if (k % 2 === 0) {
          expect(to.x).toBe(points[k].x)
          expect(to.y).toBeGreaterThan(points[k].y)
        } else expect(Math.abs(to.x - points[k].x)).toBe(1)
      }
    }
  }
})

test('足した線は、行き先を変え、もう一度押すと消える', () => {
  const bars: Bar[] = [{ gap: 0, row: 3, tilt: [0, 0] }]
  const added = toggleBar(bars, 1, 5.4)!
  expect(added.at(-1)).toMatchObject({ gap: 1, row: 5.5, own: true })
  expect(pathFrom({ bars }, 0).at(-1)!.x).toBe(1)
  expect(pathFrom({ bars: added }, 0).at(-1)!.x).toBe(2)
  expect(toggleBar(added, 1, 5.8)).toEqual(bars)
  // はじめからある線は消えず、隣の足した線と同じ高さには並ばない
  expect(toggleBar(bars, 0, 3)).toHaveLength(2)
  expect(toggleBar(added, 0, 5.5)!.at(-1)!.row).not.toBe(5.5)
})

test('足す場所がなくなったら、何も起きない', () => {
  let bars: Bar[] = []
  for (let row = 0.5; row < ROWS - 1; row++) bars = toggleBar(bars, 0, row)!
  expect(bars).toHaveLength(ROWS - 1)
  expect(toggleBar(bars, 1, 6)).toBeNull()
})

test('道の途中までは、進んだ長さで決まる', () => {
  const points = pathFrom({ bars: [{ gap: 0, row: 3, tilt: [0, 0] }] }, 0)
  expect(pathUntil(points, 0)).toEqual([points[0], points[0]])
  expect(pathUntil(points, 2).at(-1)!.y).toBeCloseTo(1)
  expect(pathUntil(points, pathLength(points) + 1)).toEqual(points)
})

test('途中のくじは読み直せ、壊れた値は使わない', () => {
  const round = { ...createRound(5, seededRandom()), done: [3, 1] }
  round.bars = toggleBar(round.bars, 2, 6)!
  expect(parseRound(JSON.stringify(round), 5)).toEqual(round)
  for (const broken of [null, '{', '5', 'null', '{}', JSON.stringify({ ...round, order: [0, 0, 1, 2, 3] }), JSON.stringify({ ...round, done: [9] }), JSON.stringify({ ...round, bars: [{ gap: 4, row: 1, tilt: [0, 0] }] })]) {
    expect(parseRound(broken, 5), String(broken)).toBeNull()
  }
  expect(parseRound(JSON.stringify(round), 4)).toBeNull()
})

test('名前と結果は、書いた所だけ変わり、壊れた値は、はじめの値にする', () => {
  const setup = { ...initialSetup(), results: ['', 'そうじ', '', '', '', '', '', ''] }
  expect([0, 1, 2].map((i) => resultText(setup, i))).toEqual(['あたり', 'そうじ', 'はずれ'])
  expect([0, 1, 2].map((i) => resultText({ ...setup, kind: 'order' }, i))).toEqual(['1番', 'そうじ', '3番'])
  expect(parseSetup(JSON.stringify(setup))).toEqual(setup)
  for (const broken of [null, '{', 'null', '{"people":"5","names":[1],"results":{}}']) expect(parseSetup(broken)).toEqual(initialSetup())
  expect(parseSetup('{"people":99}').people).toBe(MAX_PEOPLE)
})

test('当たりの音は、当たりのときだけ鳴らす', () => {
  expect(['あたり', '大当たり', '当たり！'].map(isHit)).toEqual([true, true, true])
  expect(['はずれ', '当たりなし', '1番'].map(isHit)).toEqual([false, false, false])
})
