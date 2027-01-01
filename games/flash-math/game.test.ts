import { expect, it } from 'vitest'
import { seededRandom } from '../../src/random.ts'
import { LEVELS, advance, countOf, createGame, interrupt, intervalOf, playJoker, totalOf } from './game.ts'

it('難しさごとに決まった桁数の数字が出て、同じ数字は続かない', () => {
  const random = seededRandom()
  LEVELS.forEach((level, i) => {
    let game = createGame(level, random)
    for (let n = 0; n < 50; n++) {
      expect(game.numbers).toHaveLength(countOf(n))
      game.numbers.forEach((number, k) => {
        expect(String(number)).toHaveLength(i + 1)
        expect(number).not.toBe(game.numbers[k - 1])
      })
      game = advance(game, random)
    }
    expect(game.cleared).toBe(50)
  })
})

it('正解するほど数字が増えて速くなり、途中で止まる', () => {
  expect([0, 1, 2, 3, 24, 100].map(countOf)).toEqual([3, 3, 4, 4, 15, 15])
  for (const level of LEVELS) {
    const intervals = Array.from({ length: 60 }, (_, cleared) => intervalOf({ level, cleared, replaying: false }))
    expect(intervals).toEqual([...intervals].sort((a, b) => b - a))
    expect(intervals[1]).toBeLessThan(intervals[0])
    expect(intervals.at(-1)).toBeGreaterThanOrEqual(300)
  }
})

it('ジョーカーは1回だけ使え、同じ問題をゆっくり見直す。次の問題は元の速さに戻る', () => {
  const random = seededRandom()
  const game = createGame('normal', random)
  const replay = playJoker(game)
  expect(replay).toMatchObject({ numbers: game.numbers, joker: true, replaying: true })
  expect(intervalOf(replay)).toBe(intervalOf(game) * 2)
  const next = advance(replay, random)
  expect(next).toMatchObject({ joker: true, replaying: false })
  expect(playJoker(next)).toBe(next)
})

it('見ている途中で止めると問題が変わる。ジョーカーで見直しているときは変わらない', () => {
  const random = seededRandom()
  const game = createGame('hard', random)
  const other = interrupt(game, random)
  expect(other.numbers).not.toEqual(game.numbers)
  expect(other.cleared).toBe(0)
  expect(totalOf(other)).toBe(other.numbers[0] + other.numbers[1] + other.numbers[2])
  const replay = playJoker(game)
  expect(interrupt(replay, random)).toBe(replay)
})
