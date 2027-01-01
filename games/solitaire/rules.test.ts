import { describe, expect, it } from 'vitest'
import { JOKER } from './cards.ts'
import { JOKER_HOME, PILES, STOCK, TABLEAU, WASTE, apply, canPick, canPlace, deal, isCleared } from './rules.ts'
import type { Table } from './rules.ts'

const ordered = Array.from({ length: 52 }, (_, i) => i)
const [SPADE, HEART, CLUB, DIAMOND] = [0, 13, 26, 39].map((base) => (rank: number) => base + rank - 1)

/** 書いた置き場のほかは空の場。 */
function table(piles: Record<number, number[]>, hidden: number[] = []): Table {
  return {
    piles: Array.from({ length: PILES }, (_, i) => piles[i] ?? []),
    hidden: Array.from({ length: 7 }, (_, i) => hidden[i] ?? 0),
    jokerUsed: false,
  }
}

it('場札に1枚から7枚を配り、いちばん上だけを表にして、残り24枚を山札にする', () => {
  const { piles, hidden } = deal(ordered)
  expect(piles.map((pile) => pile.length)).toEqual([24, 0, 0, 0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 1])
  expect(hidden).toEqual([0, 1, 2, 3, 4, 5, 6])
  expect(piles.flat().toSorted((a, b) => a - b)).toEqual([...ordered, JOKER])
})

describe('山札', () => {
  it('めくった最後のカードがいちばん上になり、なくなったら元の順番に戻る', () => {
    const start = table({ [STOCK]: [1, 2, 3, 4] })
    const once = apply(start, 'draw', 3)!
    expect(once.piles.slice(0, 2)).toEqual([[1], [4, 3, 2]])
    const twice = apply(once, 'draw', 3)!
    expect(twice.piles.slice(0, 2)).toEqual([[], [4, 3, 2, 1]])
    expect(apply(twice, 'draw', 3)).toEqual(start)
    expect(apply(start, 'draw', 1)!.piles.slice(0, 2)).toEqual([[1, 2, 3], [4]])
  })

  it('山札もめくった札もなければ、何もできない', () => {
    expect(apply(table({}), 'draw', 1)).toBeNull()
  })
})

describe('持てるカード', () => {
  it('場札は表のカードを途中からでも、ほかはいちばん上だけを持てる', () => {
    const cards = table({ [STOCK]: [1], [WASTE]: [2, 3], 2: [0, 1], [TABLEAU]: [20, CLUB(9), HEART(8)] }, [1])
    expect([0, 1, 2, 3].map((i) => canPick(cards, TABLEAU, i))).toEqual([false, true, true, false])
    expect([0, 1].map((i) => canPick(cards, WASTE, i))).toEqual([false, true])
    expect([0, 1].map((i) => canPick(cards, 2, i))).toEqual([false, true])
    expect(canPick(cards, STOCK, 0)).toBe(false)
  })
})

describe('置ける場所', () => {
  it('場札には、色が違って1つ小さいカードを重ねる', () => {
    const cards = table({ [TABLEAU]: [SPADE(8)] })
    expect([HEART(7), DIAMOND(7), CLUB(7), HEART(6), HEART(9)].map((card) => canPlace(cards, TABLEAU, card, 1))).toEqual([
      true,
      true,
      false,
      false,
      false,
    ])
  })

  it('空いた列には、Kだけを置ける', () => {
    expect(canPlace(table({}), TABLEAU, HEART(13), 1)).toBe(true)
    expect(canPlace(table({}), TABLEAU, HEART(12), 1)).toBe(false)
  })

  it('組札には、同じマークをAから順に1枚ずつ重ねる', () => {
    const cards = table({ 3: [HEART(1)] })
    expect(canPlace(cards, 3, HEART(2), 1)).toBe(true)
    expect(canPlace(cards, 3, HEART(3), 1)).toBe(false)
    expect(canPlace(cards, 3, HEART(2), 2)).toBe(false)
    expect(canPlace(cards, 2, HEART(1), 1)).toBe(false)
    expect(canPlace(cards, 2, SPADE(1), 1)).toBe(true)
  })

  it('山札とめくった札には置けない', () => {
    const cards = table({ [WASTE]: [SPADE(8)] })
    expect(canPlace(cards, WASTE, HEART(7), 1)).toBe(false)
    expect(canPlace(cards, STOCK, HEART(13), 1)).toBe(false)
  })
})

describe('ジョーカー', () => {
  const home = { [JOKER_HOME]: [JOKER] }
  const start = table({ ...home, [WASTE]: [HEART(1)], [TABLEAU]: [1, SPADE(4)], [TABLEAU + 1]: [CLUB(9)] }, [1])
  const move = (cards: Table, from: number, count: number, to: number) => apply(cards, { from, count, to }, 1)
  const placed = move(start, JOKER_HOME, 1, TABLEAU)!

  it('どの列にも、空いた列にも置けるが、組札には置けない', () => {
    expect(placed.piles[TABLEAU]).toEqual([1, SPADE(4), JOKER])
    expect(placed.hidden[0]).toBe(1)
    expect(move(start, JOKER_HOME, 1, TABLEAU + 2)!.piles[TABLEAU + 2]).toEqual([JOKER])
    for (const to of [2, 3, 4, 5]) expect(move(start, JOKER_HOME, 1, to)).toBeNull()
  })

  it('上には、数字と色に関係なく、どのカードでも置け、まとめて動かせる', () => {
    const covered = move(placed, WASTE, 1, TABLEAU)!
    expect(covered.piles[TABLEAU]).toEqual([1, SPADE(4), JOKER, HEART(1)])
    expect(move(placed, TABLEAU + 1, 1, TABLEAU)).not.toBeNull()
    expect(move(covered, TABLEAU, 2, TABLEAU + 1)!.piles[TABLEAU + 1]).toEqual([CLUB(9), JOKER, HEART(1)])
  })

  it('片付けると、もう使えない', () => {
    const away = move(placed, TABLEAU, 1, JOKER_HOME)!
    expect(away.piles[TABLEAU]).toEqual(start.piles[TABLEAU])
    expect(away.piles[JOKER_HOME]).toEqual([JOKER])
    expect(move(away, JOKER_HOME, 1, TABLEAU)).toBeNull()
    expect(move(start, WASTE, 1, JOKER_HOME), 'ほかのカードは置けない').toBeNull()
  })
})

describe('動かす', () => {
  const cards = table({ [TABLEAU]: [1, 2, HEART(8), SPADE(7)], [TABLEAU + 1]: [CLUB(9)] }, [2])

  it('まとめて動かすと順番が保たれ、下の裏向きのカードが表になる', () => {
    const next = apply(cards, { from: TABLEAU, count: 2, to: TABLEAU + 1 }, 1)!
    expect(next.piles[TABLEAU + 1]).toEqual([CLUB(9), HEART(8), SPADE(7)])
    expect(next.piles[TABLEAU]).toEqual([1, 2])
    expect(next.hidden[0]).toBe(1)
    expect(cards.piles[TABLEAU], '元の場は変わらない').toHaveLength(4)
  })

  it('置けない場所や、裏向きのカードや、ない置き場へは動かせない', () => {
    expect(apply(cards, { from: TABLEAU, count: 1, to: TABLEAU + 1 }, 1)).toBeNull()
    expect(apply(cards, { from: TABLEAU, count: 3, to: TABLEAU + 1 }, 1)).toBeNull()
    expect(apply(cards, { from: TABLEAU, count: 0, to: TABLEAU + 1 }, 1)).toBeNull()
    expect(apply(cards, { from: TABLEAU, count: 2, to: 99 }, 1)).toBeNull()
  })
})

it('4つの組札が全部そろったときだけ、クリアになる', () => {
  const full = [0, 13, 26, 39].map((base) => ordered.slice(base, base + 13))
  const piles = Object.fromEntries(full.map((pile, i) => [i + 2, pile]))
  expect(isCleared(table(piles))).toBe(true)
  expect(isCleared(table({ ...piles, 5: full[3].slice(0, 12), [TABLEAU]: [51] }))).toBe(false)
})
