import { suitOf } from './cards.ts'
import { FOUNDATION, JOKER_HOME, STOCK, TABLEAU, WASTE, apply, canPlace, isCleared } from './rules.ts'
import type { DrawCount, Move, Table } from './rules.ts'

const PLAYS = 20

/**
 * 先を読まない人のつもりで1回遊び、クリアできたかを返す。
 * 見えているカードだけで、裏向きのカードが表になる手、めくった札を使う手、組札に重ねる手を選び、なければめくる。
 */
export function playCasually(start: Table, drawCount: DrawCount, random: () => number): boolean {
  let table = start
  let idleDraws = 0
  // 山札をひと回りしても使える札がなければ、あきらめる
  while (idleDraws <= (table.piles[STOCK].length + table.piles[WASTE].length) / drawCount + 2) {
    const moves = goodMoves(table)
    const move = moves.length > 0 ? moves[Math.floor(random() * moves.length)] : 'draw'
    const next = apply(table, move, drawCount)
    if (!next) return isCleared(table)
    if (isCleared(next)) return true
    idleDraws = move === 'draw' ? idleDraws + 1 : 0
    table = next
  }
  return false
}

/** 場が必ず先へ進む手。ジョーカーは使わない。どれも後戻りしないので、いつかは終わる。 */
function goodMoves(table: Table): Move[] {
  const { piles, hidden } = table
  const moves: Move[] = []
  for (let from = WASTE; from < JOKER_HOME; from++) {
    if (from >= FOUNDATION && from < TABLEAU) continue
    const pile = piles[from]
    if (pile.length === 0) continue
    const top = pile[pile.length - 1]
    const home = FOUNDATION + suitOf(top)
    if (canPlace(table, home, top, 1)) moves.push({ from, count: 1, to: home })
    // 場札は、裏向きのカードが表になるときだけ、表のカードを全部まとめて動かす
    const index = from === WASTE ? pile.length - 1 : hidden[from - TABLEAU]
    if (from !== WASTE && index === 0) continue
    for (let to = TABLEAU; to < JOKER_HOME; to++) {
      if (to !== from && canPlace(table, to, pile[index], pile.length - index)) {
        moves.push({ from, count: pile.length - index, to })
        break
      }
    }
  }
  return moves
}

/** 先を読まずに PLAYS 回遊んで、半分以上クリアできる配り方か。 */
export function isEasy(table: Table, drawCount: DrawCount, random: () => number): boolean {
  let wins = 0
  for (let i = 0; i < PLAYS; i++) {
    if (playCasually(table, drawCount, random)) wins++
    // ほとんどの配り方はここで外れるので、早めに見切って、待たせないようにする
    if (i === 2 && wins === 0) return false
  }
  return wins * 2 >= PLAYS
}
