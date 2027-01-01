import { expect, it } from 'vitest'
import { arrange, dropPile } from './layout.ts'
import { FOUNDATION, JOKER_HOME, PILES, TABLEAU, WASTE, deal } from './rules.ts'
import type { Table } from './rules.ts'

const table = deal(Array.from({ length: 52 }, (_, i) => i))
/** 裏向き6枚の上に、KからAまでの13枚が重なった、いちばん長い列。 */
const longest: Table = {
  piles: Array.from({ length: PILES }, (_, i) => (i === TABLEAU + 6 ? Array.from({ length: 19 }, (_, card) => card) : [])),
  hidden: [0, 0, 0, 0, 0, 0, 6],
  jokerUsed: false,
}

const SIZES: [string, number, number][] = [
  ['スマホの縦', 340, 520],
  ['スマホの横', 520, 320],
  ['パソコン', 700, 640],
]

it.each(SIZES)('%sで、どのカードも盤面に収まり、下のカードほど見える', (_, width, height) => {
  for (const cards of [table, longest]) {
    const layout = arrange(cards, width, height, 1)
    for (const { x, y } of layout.cards) {
      expect(x).toBeGreaterThanOrEqual(-0.01)
      expect(x + layout.width).toBeLessThanOrEqual(width + 0.01)
      expect(y + layout.height).toBeLessThanOrEqual(height + 0.01)
    }
    for (const pile of cards.piles.slice(TABLEAU, JOKER_HOME)) {
      const tops = pile.map((card) => layout.cards[card].y)
      expect(new Set(tops).size, '完全には重ならない').toBe(tops.length)
      expect(tops).toEqual(tops.toSorted((a, b) => a - b))
    }
  }
})

it('3枚ずつめくるときだけ、めくった札の上の3枚を横にずらす', () => {
  const waste: Table = { ...longest, piles: longest.piles.map((_, i) => (i === WASTE ? [0, 1, 2, 3] : [])) }
  const xs = (drawCount: 1 | 3) => new Set(arrange(waste, 340, 520, drawCount).cards.map(({ x }) => x)).size
  expect(xs(1)).toBe(1)
  expect(xs(3)).toBe(3)
})

it('離した場所に、いちばん広く重なる置き場を選ぶ', () => {
  const layout = arrange(table, 340, 520, 1)
  const at = (pile: number, dx = 0) => ({ x: layout.piles[pile].x + layout.width * dx, y: layout.piles[pile].y })
  const [left, right] = [TABLEAU + 2, TABLEAU + 3]
  expect(dropPile(layout, at(left, 0.3), [left, right])).toBe(left)
  expect(dropPile(layout, at(left, 0.8), [left, right])).toBe(right)
  expect(dropPile(layout, at(left, 0.3), [right]), '少しでも重なれば、置ける方へ置く').toBe(right)
  expect(dropPile(layout, at(TABLEAU), [right])).toBeNull()
  expect(dropPile(layout, at(FOUNDATION + 3), [FOUNDATION]), '組札はどのマークの場所でもよい').toBe(FOUNDATION)
})
