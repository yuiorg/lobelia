import type { Card } from './cards.ts'
import { apply, deal } from './rules.ts'
import type { DrawCount, Move, Table } from './rules.ts'

/** tables は配った直後から今までの場で、いちばん後ろが今の場。1つ前に戻せば「1手戻す」になる。 */
export type Game = {
  cards: readonly Card[]
  drawCount: DrawCount
  moves: readonly Move[]
  tables: readonly Table[]
}

export const createGame = (cards: readonly Card[], drawCount: DrawCount): Game => ({
  cards,
  drawCount,
  moves: [],
  tables: [deal(cards)],
})

export const tableOf = (game: Game): Table => game.tables.at(-1)!

/** ジョーカーを使ったか。使った操作まで戻すと、使わなかったことになる。 */
export const usedJoker = ({ moves }: Game) => moves.some((move) => move !== 'draw' && move.joker)

/** ルールに合わないか、ジョーカーの2回目なら null。 */
export function play(game: Game, move: Move): Game | null {
  if (move !== 'draw' && move.joker && usedJoker(game)) return null
  const table = apply(tableOf(game), move, game.drawCount)
  return table && { ...game, moves: [...game.moves, move], tables: [...game.tables, table] }
}

/** まだ何もしていなければ null。 */
export function undo(game: Game): Game | null {
  if (game.moves.length === 0) return null
  return { ...game, moves: game.moves.slice(0, -1), tables: game.tables.slice(0, -1) }
}
