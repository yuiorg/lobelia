import { createGame, play } from './game.ts'
import type { Game } from './game.ts'
import type { DrawCount, Move } from './rules.ts'

/** 続きから遊ぶために残すもの。elapsed は、かかった時間（ミリ秒）。 */
export type Saved = { game: Game; elapsed: number }

/** 閉じたあとでも1手ずつ戻せるように、配ったカードと操作をすべて残す。めくる操作は 0、動かす操作は [from, count, to]、ジョーカーで動かす操作は後ろに 1 を足す。 */
export function formatGame({ game, elapsed }: Saved): string {
  const moves = game.moves.map((move) => (move === 'draw' ? 0 : [move.from, move.count, move.to, ...(move.joker ? [1] : [])]))
  return JSON.stringify({ cards: game.cards, moves, elapsed })
}

/** 保存した操作をはじめからたどって、ゲームに戻す。なかったり、ルールに合わなかったりしたら null。 */
export function parseGame(saved: string | null, drawCount: DrawCount): Saved | null {
  try {
    const { cards, moves, elapsed } = JSON.parse(saved ?? '')
    if (!isDeck(cards) || !Array.isArray(moves) || !Number.isFinite(elapsed) || elapsed < 0) return null
    let game: Game | null = createGame(cards, drawCount)
    for (const saved of moves) {
      game = play(game, parseMove(saved))
      if (!game) return null
    }
    return { game, elapsed }
  } catch {
    return null
  }
}

function parseMove(saved: unknown): Move {
  if (saved === 0) return 'draw'
  const [from, count, to, joker] = saved as number[]
  return joker === 1 ? { from, count, to, joker: true } : { from, count, to }
}

/** 52枚が1枚ずつそろっているか。 */
function isDeck(cards: unknown): cards is number[] {
  return Array.isArray(cards) && cards.length === 52 && cards.toSorted((a, b) => a - b).every((card, i) => card === i)
}
