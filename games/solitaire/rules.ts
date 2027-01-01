import { isRed, rankOf, suitOf } from './cards.ts'
import type { Card } from './cards.ts'

/** カードの置き場の番号。組札はマークの順に4つ、場札は左から7つ続く。 */
export const STOCK = 0
export const WASTE = 1
export const FOUNDATION = 2
export const TABLEAU = 6
export const PILES = 13

export const isFoundation = (pile: number) => pile >= FOUNDATION && pile < TABLEAU
export const isTableau = (pile: number) => pile >= TABLEAU

/** 山札から1回にめくる枚数。 */
export type DrawCount = 1 | 3

/** piles は置き場ごとに、下から順に並べたカード。hidden は、場札の列ごとの裏向きの枚数。 */
export type Table = { piles: readonly (readonly Card[])[]; hidden: readonly number[] }

/**
 * 置き場 from の上から count 枚を to へ動かす。山札をめくるか戻すときは 'draw'。
 * joker は、ジョーカーを使って、ふつうは置けない列に置くとき。1ゲームに1回だけなのは game.ts で確かめる。
 */
export type Move = 'draw' | { from: number; count: number; to: number; joker?: true }

/** 場札は左から1枚、2枚 … 7枚と配り、いちばん上だけを表にする。残りは山札にする。 */
export function deal(cards: readonly Card[]): Table {
  const columns = Array.from({ length: 7 }, (_, i) => cards.slice((i * (i + 1)) / 2, ((i + 1) * (i + 2)) / 2))
  return {
    piles: [cards.slice(28), [], [], [], [], [], ...columns],
    hidden: columns.map((column) => column.length - 1),
  }
}

/** 場札で、card の上に next を重ねられるか。赤と黒が交互で、1つずつ小さくなる。 */
const follows = (card: Card, next: Card) => isRed(next) !== isRed(card) && rankOf(next) === rankOf(card) - 1

/** 置き場 pile の index 枚目から上を、まとめて持てるか。 */
export function canPick({ piles, hidden }: Table, pile: number, index: number): boolean {
  if (pile === STOCK || index < 0 || index >= piles[pile].length) return false
  // 表のカードは途中からでも持てる。ただし、ジョーカーで置いたカードの下は、順に並んでいないので持てない
  const above = piles[pile].slice(index)
  if (isTableau(pile)) return index >= hidden[pile - TABLEAU] && above.every((card, i) => i === 0 || follows(above[i - 1], card))
  return above.length === 1
}

/** 置き場 pile に、card をいちばん下にした count 枚を置けるか。 */
export function canPlace({ piles }: Table, pile: number, card: Card, count: number): boolean {
  const top = piles[pile].at(-1)
  if (isFoundation(pile)) return count === 1 && suitOf(card) === pile - FOUNDATION && rankOf(card) === piles[pile].length + 1
  if (!isTableau(pile)) return false
  if (top === undefined) return rankOf(card) === 13
  return follows(top, card)
}

/** ジョーカーを使えば、置き場 from の上から count 枚を to へ置けるか。数字と色に関係なく、場札のどの列にも置ける。 */
export function canPlaceByJoker({ piles }: Table, from: number, count: number, to: number): boolean {
  // 列をまるごと空いた列へ移しても、何も変わらない
  return from !== to && isTableau(to) && !(isTableau(from) && count === piles[from].length && piles[to].length === 0)
}

/** 操作した後の場を返す。ルールに合わなければ null。 */
export function apply(table: Table, move: Move, drawCount: DrawCount): Table | null {
  const piles = [...table.piles]
  if (move === 'draw') {
    const [stock, waste] = piles
    if (stock.length > 0) {
      // 1枚ずつめくって重ねるので、順番が逆になる
      piles[STOCK] = stock.slice(0, -drawCount)
      piles[WASTE] = [...waste, ...stock.slice(-drawCount).reverse()]
    } else if (waste.length > 0) {
      piles[STOCK] = waste.toReversed()
      piles[WASTE] = []
    } else return null
    return { ...table, piles }
  }

  const { from, count, to, joker } = move
  if (from === to || count < 1 || !piles[from] || !piles[to]) return null
  const index = piles[from].length - count
  if (!canPick(table, from, index)) return null
  if (joker ? !canPlaceByJoker(table, from, count, to) : !canPlace(table, to, piles[from][index], count)) return null
  piles[to] = [...piles[to], ...piles[from].slice(index)]
  piles[from] = piles[from].slice(0, index)
  // 裏向きのカードがいちばん上に出たら、表にする
  const hidden = table.hidden.map((n, i) => Math.min(n, Math.max(piles[TABLEAU + i].length - 1, 0)))
  return { piles, hidden }
}

/** 全部のカードを組札に重ねたか。 */
export const isCleared = ({ piles }: Table) => piles.slice(FOUNDATION, TABLEAU).every((pile) => pile.length === 13)
