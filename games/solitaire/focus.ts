import type { Direction } from '../../src/swipe.ts'
import { FOUNDATION, PILES, STOCK, TABLEAU, isTableau } from './rules.ts'
import type { Table } from './rules.ts'

/** キーボードで選んでいる場所。山札では index を使わない。 */
export type Spot = { pile: number; index: number }

/** 置き場の、左から何列目か。組札の左は1列空いている。 */
const columnOf = (pile: number) => (isTableau(pile) ? pile - TABLEAU : pile < FOUNDATION ? pile : pile + 1)

/** 矢印キーで、次に選ぶ場所。空の置き場は飛ばす。行き先がなければ、今の場所のまま。 */
export function neighbor({ piles, hidden }: Table, spot: Spot, direction: Direction): Spot {
  const { pile, index } = spot
  const usable = (pile: number) => pile === STOCK || piles[pile].length > 0
  const topOf = (pile: number): Spot => ({ pile, index: Math.max(piles[pile].length - 1, 0) })
  const inRow = (below: boolean) =>
    Array.from({ length: PILES }, (_, i) => i).filter((other) => isTableau(other) === below && usable(other))

  if (direction === 'left' || direction === 'right') {
    const row = inRow(isTableau(pile))
    const next = direction === 'left' ? row.findLast((other) => other < pile) : row.find((other) => other > pile)
    return next === undefined ? spot : topOf(next)
  }
  if (isTableau(pile)) {
    const next = index + (direction === 'up' ? -1 : 1)
    if (next >= hidden[pile - TABLEAU] && next < piles[pile].length) return { pile, index: next }
    if (direction === 'down') return spot
  } else if (direction === 'up') return spot

  // 上の段と下の段の間は、いちばん近い列へ移る
  const distance = (other: number) => Math.abs(columnOf(other) - columnOf(pile))
  const nearest = inRow(!isTableau(pile)).toSorted((a, b) => distance(a) - distance(b))[0]
  if (nearest === undefined) return spot
  return isTableau(nearest) ? { pile: nearest, index: hidden[nearest - TABLEAU] } : topOf(nearest)
}
