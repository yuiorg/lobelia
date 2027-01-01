import { expect, it } from 'vitest'
import { seededRandom } from '../../src/random.ts'
import { apply, deal, isCleared } from './rules.ts'
import type { DrawCount, Table } from './rules.ts'
import { shuffleSolvable, solve } from './solver.ts'

it.each([1, 3] as DrawCount[])('%i枚ずつめくるとき、出す配り方は、見つけた操作どおりに動かすとクリアできる', (drawCount) => {
  const random = seededRandom()
  for (let i = 0; i < 10; i++) {
    const start = deal(shuffleSolvable(random, drawCount))
    const moves = solve(start, drawCount, 2000)!
    const end = moves.reduce<Table | null>((table, move) => table && apply(table, move, drawCount), start)
    expect(end && isCleared(end)).toBe(true)
  }
})

it('Aがどうやっても取り出せない場は、解けないとわかる', () => {
  const piles = Array.from({ length: 13 }, (_, i) => (i === 6 ? [0, 12, 25] : []))
  // スペードのAの上に、置く場所のない2枚が重なり、ほかの列はすべて動かせない札で埋まっている
  for (let i = 7; i < 13; i++) piles[i] = [1, 2, 3, 4, 5, 6, 7].slice(i - 7, i - 6)
  expect(solve({ piles, hidden: [2, 0, 0, 0, 0, 0, 0], jokerUsed: false }, 1, 2000)).toBeNull()
})
