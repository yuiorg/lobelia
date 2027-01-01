import { expect, it } from 'vitest'
import { seededRandom } from '../../src/random.ts'
import { playCasually } from './casual.ts'
import { deal } from './rules.ts'
import { shuffleSolvable } from './solver.ts'

it('3枚ずつめくるときは、先を読まずに遊んでも、だいたい半分はクリアできる配り方を出す', () => {
  const random = seededRandom()
  const plays = Array.from({ length: 20 }, () => deal(shuffleSolvable(random, 3))).flatMap((table) =>
    Array.from({ length: 50 }, () => playCasually(table, 3, random)),
  )
  expect(plays.filter(Boolean).length / plays.length).toBeGreaterThan(0.45)
})

it('Aが取り出せない場では、あきらめて終わる', () => {
  const piles = Array.from({ length: 13 }, (_, i) => (i === 6 ? [0, 12, 25] : i === 0 ? [30, 31, 32, 33] : []))
  expect(playCasually({ piles, hidden: [2, 0, 0, 0, 0, 0, 0], jokerUsed: false }, 3, seededRandom())).toBe(false)
})
