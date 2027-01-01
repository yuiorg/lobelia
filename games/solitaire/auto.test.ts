import { describe, expect, it } from 'vitest'
import { autoMove, finishMoves } from './auto.ts'
import { JOKER } from './cards.ts'
import { JOKER_HOME, PILES, TABLEAU, WASTE, apply, isCleared } from './rules.ts'
import type { DrawCount, Table } from './rules.ts'

const [SPADE, HEART, CLUB, DIAMOND] = [0, 13, 26, 39].map((base) => (rank: number) => base + rank - 1)

function table(piles: Record<number, number[]>, hidden: number[] = []): Table {
  return {
    piles: Array.from({ length: PILES }, (_, i) => piles[i] ?? []),
    hidden: Array.from({ length: 7 }, (_, i) => hidden[i] ?? 0),
    jokerUsed: false,
  }
}

describe('押すだけで動かす', () => {
  it('組札、カードのある列、空いた列の順に選ぶ', () => {
    const piles = { [WASTE]: [HEART(2)], [TABLEAU + 1]: [SPADE(3)] }
    expect(autoMove(table({ ...piles, 3: [HEART(1)] }), WASTE, 0)).toEqual({ from: WASTE, count: 1, to: 3 })
    expect(autoMove(table(piles), WASTE, 0)).toEqual({ from: WASTE, count: 1, to: TABLEAU + 1 })
    expect(autoMove(table({ [WASTE]: [HEART(13)], [TABLEAU]: [SPADE(3)] }), WASTE, 0)).toEqual({
      from: WASTE,
      count: 1,
      to: TABLEAU + 1,
    })
  })

  it('途中のカードを押すと、上に重なったカードごと動く', () => {
    const cards = table({ [TABLEAU]: [1, HEART(8), SPADE(7)], [TABLEAU + 3]: [CLUB(9)] }, [1])
    expect(autoMove(cards, TABLEAU, 1)).toEqual({ from: TABLEAU, count: 2, to: TABLEAU + 3 })
  })

  it('裏向きのカード、組札のカード、置き場のないカードは動かさない。Kを空いた列から空いた列へも動かさない', () => {
    expect(autoMove(table({ [TABLEAU]: [HEART(1), 5] }, [1]), TABLEAU, 0)).toBeNull()
    expect(autoMove(table({ 3: [HEART(1)], [TABLEAU]: [SPADE(2)] }), 3, 0)).toBeNull()
    expect(autoMove(table({ [WASTE]: [HEART(5)] }), WASTE, 0)).toBeNull()
    expect(autoMove(table({ [TABLEAU]: [HEART(13)] }), TABLEAU, 0)).toBeNull()
  })
})

describe('ジョーカー', () => {
  it('ほかに置ける所がないときだけ、ジョーカーの上に置く', () => {
    const piles = { [WASTE]: [HEART(5)], [TABLEAU]: [JOKER], [TABLEAU + 1]: [SPADE(9)] }
    expect(autoMove(table(piles), WASTE, 0)).toEqual({ from: WASTE, count: 1, to: TABLEAU })
    expect(autoMove(table({ ...piles, [TABLEAU + 1]: [SPADE(6)] }), WASTE, 0)).toEqual({ from: WASTE, count: 1, to: TABLEAU + 1 })
  })

  it('上に何もないジョーカーは片付け、カードがあれば動かさない。置き場のジョーカーは、行き先を決めない', () => {
    expect(autoMove(table({ [TABLEAU]: [SPADE(4), JOKER] }), TABLEAU, 1)).toEqual({ from: TABLEAU, count: 1, to: JOKER_HOME })
    expect(autoMove(table({ [TABLEAU]: [JOKER, SPADE(4)], [TABLEAU + 1]: [SPADE(9)] }), TABLEAU, 0)).toBeNull()
    expect(autoMove(table({ [JOKER_HOME]: [JOKER] }), JOKER_HOME, 0)).toBeNull()
  })
})

describe('残りを片付ける', () => {
  /** J までは組札に重ね、Q と K だけが残っている。 */
  const home = Object.fromEntries([0, 13, 26, 39].map((base, i) => [i + 2, Array.from({ length: 11 }, (_, n) => base + n)]))
  const columns = { [TABLEAU]: [SPADE(13), HEART(12)], [TABLEAU + 1]: [HEART(13), SPADE(12)] }

  it.each([1, 3] as DrawCount[])('%i枚めくりで、返した操作どおりに動かすとクリアになる', (drawCount) => {
    const start = table({ ...home, ...columns, 0: [CLUB(12), CLUB(13)], [WASTE]: [DIAMOND(13), DIAMOND(12)] })
    const moves = finishMoves(start, drawCount)!
    expect(isCleared(moves.reduce((cards, move) => apply(cards, move, drawCount)!, start))).toBe(true)
  })

  it('ジョーカーがカードの間に残っていても、片付けてクリアする', () => {
    const start = table({ ...home, [TABLEAU]: [SPADE(13), JOKER, HEART(12)], [TABLEAU + 1]: [HEART(13), SPADE(12)], 0: [CLUB(13), CLUB(12), DIAMOND(13), DIAMOND(12)] })
    const moves = finishMoves(start, 1)!
    expect(isCleared(moves.reduce((cards, move) => apply(cards, move, 1)!, start))).toBe(true)
  })

  it('裏向きのカードがあるとき、めくっても取り出せないとき、もうクリアしているときは何も返さない', () => {
    const rest = { ...home, ...columns, [TABLEAU + 2]: [CLUB(13), DIAMOND(12)], [TABLEAU + 3]: [DIAMOND(13), CLUB(12)] }
    expect(finishMoves(table(rest), 1)).not.toBeNull()
    expect(finishMoves(table(rest, [1]), 1)).toBeNull()
    // 3枚めくりでは、いつもKが上に来て、Qを取り出せない
    expect(finishMoves(table({ ...home, ...columns, 0: [CLUB(13), CLUB(12), DIAMOND(12)], [TABLEAU + 2]: [DIAMOND(13)] }), 3)).toBeNull()
    const done = Object.fromEntries([0, 13, 26, 39].map((base, i) => [i + 2, Array.from({ length: 13 }, (_, n) => base + n)]))
    expect(finishMoves(table(done), 1)).toBeNull()
  })
})
