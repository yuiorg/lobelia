import { expect, it } from 'vitest'
import { neighbor } from './focus.ts'
import type { Spot } from './focus.ts'
import { PILES, STOCK, TABLEAU, WASTE } from './rules.ts'
import type { Table } from './rules.ts'

/** 1列目は裏1枚と表2枚、2列目は空、3列目は1枚。めくった札が1枚あり、組札はハートだけ。 */
const table: Table = {
  piles: Array.from({ length: PILES }, (_, i) => ({ 1: [9], 3: [13], [TABLEAU]: [1, 2, 3], [TABLEAU + 2]: [4] })[i] ?? []),
  hidden: [1, 0, 0, 0, 0, 0, 0],
  jokerUsed: false,
}
const spot = (pile: number, index = 0): Spot => ({ pile, index })

it('左右では、空の置き場を飛ばして、いちばん上のカードへ移る', () => {
  expect(neighbor(table, spot(TABLEAU, 1), 'right')).toEqual(spot(TABLEAU + 2))
  expect(neighbor(table, spot(TABLEAU + 2), 'left')).toEqual(spot(TABLEAU, 2))
  expect(neighbor(table, spot(WASTE), 'right')).toEqual(spot(3))
  expect(neighbor(table, spot(WASTE), 'left'), '山札は空でも選べる').toEqual(spot(STOCK))
  expect(neighbor(table, spot(3), 'right'), '端では動かない').toEqual(spot(3))
})

it('上下では、列の表のカードを順に選び、端からは近い列の上の段と下の段へ移る', () => {
  expect(neighbor(table, spot(TABLEAU, 2), 'up')).toEqual(spot(TABLEAU, 1))
  expect(neighbor(table, spot(TABLEAU, 1), 'up')).toEqual(spot(STOCK))
  expect(neighbor(table, spot(TABLEAU + 2), 'up')).toEqual(spot(WASTE))
  expect(neighbor(table, spot(STOCK), 'down')).toEqual(spot(TABLEAU, 1))
  expect(neighbor(table, spot(3), 'down')).toEqual(spot(TABLEAU + 2))
  expect(neighbor(table, spot(TABLEAU, 2), 'down')).toEqual(spot(TABLEAU, 2))
  expect(neighbor(table, spot(STOCK), 'up')).toEqual(spot(STOCK))
})
