import { JOKER, suitOf } from './cards.ts'
import { FOUNDATION, JOKER_HOME, STOCK, TABLEAU, WASTE, apply, canPick, canPlace, isCleared, isFoundation, isTableau } from './rules.ts'
import type { DrawCount, Move, Table } from './rules.ts'

/**
 * 置き場 pile の index 枚目から上を、押すだけで動かすときの操作。動かせなければ null。
 * 組札、カードのある列、空いた列、ジョーカーの上の順に選ぶ。使い終わったジョーカーは片付ける。
 * 組札に重ねたカードは、うっかり戻さないように動かさない。
 */
export function autoMove(table: Table, pile: number, index: number): Move | null {
  if (isFoundation(pile) || pile === JOKER_HOME || !canPick(table, pile, index)) return null
  const card = table.piles[pile][index]
  const count = table.piles[pile].length - index
  // どこにでも置けるので、上にカードがある間は、行き先を決めない
  if (card === JOKER) return count === 1 ? { from: pile, count, to: JOKER_HOME } : null
  const home = FOUNDATION + suitOf(card)
  if (canPlace(table, home, card, count)) return { from: pile, count, to: home }

  const columns = Array.from({ length: JOKER_HOME - TABLEAU }, (_, i) => TABLEAU + i).filter(
    (to) => to !== pile && canPlace(table, to, card, count),
  )
  // 列のいちばん下から空いた列へ動かしても、何も変わらない
  const moved = isTableau(pile) && index === 0
  const topOf = (to: number) => table.piles[to].at(-1)
  const to =
    columns.find((to) => topOf(to) !== undefined && topOf(to) !== JOKER) ??
    columns.find((to) => topOf(to) === undefined && !moved) ??
    columns.find((to) => topOf(to) === JOKER)
  return to === undefined ? null : { from: pile, count, to }
}

/** 裏向きのカードがなくなり、組札に重ねていくだけでクリアできるなら、残りの操作をすべて返す。できなければ null。 */
export function finishMoves(start: Table, drawCount: DrawCount): Move[] | null {
  if (start.hidden.some((count) => count > 0)) return null
  const moves: Move[] = []
  let table = start
  // 1枚も重ねられないまま続けてめくった回数。山札をひと回りしたらあきらめる
  let draws = 0
  while (!isCleared(table)) {
    const move = homeMove(table) ?? 'draw'
    draws = move === 'draw' ? draws + 1 : 0
    const next = draws > table.piles[STOCK].length + table.piles[WASTE].length + 1 ? null : apply(table, move, drawCount)
    if (!next) return null
    moves.push(move)
    table = next
  }
  return moves.length > 0 ? moves : null
}

/** 組札に重ねられる札があれば、その操作。なければ、下のカードを使えるようにジョーカーを片付ける。 */
function homeMove(table: Table): Move | null {
  for (let from = WASTE; from < JOKER_HOME; from++) {
    const top = table.piles[from].at(-1)
    if (isFoundation(from) || top === undefined) continue
    const to = FOUNDATION + suitOf(top)
    if (top !== JOKER && canPlace(table, to, top, 1)) return { from, count: 1, to }
  }
  const joker = table.piles.findIndex((pile, i) => isTableau(i) && pile.at(-1) === JOKER)
  return joker < 0 ? null : { from: joker, count: 1, to: JOKER_HOME }
}
