import { createGame, play, tableOf } from './game.ts'
import { JOKER } from './cards.ts'
import type { Game } from './game.ts'
import { JOKER_HOME } from './rules.ts'
import type { DrawCount, Move } from './rules.ts'

/** 続きから遊ぶために残すもの。elapsed は、かかった時間（ミリ秒）。 */
export type Saved = { game: Game; elapsed: number }

/** 閉じたあとでも1手ずつ戻せるように、配ったカードと操作をすべて残す。めくる操作は 0、動かす操作は [from, count, to]。 */
export function formatGame({ game, elapsed }: Saved): string {
  const moves = game.moves.map((move) => (move === 'draw' ? 0 : [move.from, move.count, move.to]))
  return JSON.stringify({ cards: game.cards, moves, elapsed })
}

/** 保存した操作をはじめからたどって、ゲームに戻す。なかったり、ルールに合わなかったりしたら null。 */
export function parseGame(saved: string | null, drawCount: DrawCount): Saved | null {
  try {
    const { cards, moves, elapsed } = JSON.parse(saved ?? '')
    if (!isDeck(cards) || !Array.isArray(moves) || !Number.isFinite(elapsed) || elapsed < 0) return null
    let game: Game | null = createGame(cards, drawCount)
    const old = moves.some(isOldJoker)
    for (const saved of moves) {
      if (isOldJoker(saved)) game = play(game, { from: JOKER_HOME, count: 1, to: saved[2] })
      game = game && play(game, parseMove(saved))
      if (!game) return null
      if (old) game = putAwayJoker(game)
    }
    return { game, elapsed }
  } catch {
    return null
  }
}

function parseMove(saved: unknown): Move {
  if (saved === 0) return 'draw'
  const [from, count, to] = saved as number[]
  return { from, count, to }
}

/**
 * はじめのジョーカーは、カードとしては置かず、好きなカードを1回だけ好きな列に置けるものだった。その操作は [from, count, to, 1] で残っている。
 * 下にジョーカーを置いたことにし、上のカードがなくなったらすぐ片付けて、そのあとの操作をそのままたどれるようにする。
 */
const isOldJoker = (saved: unknown): saved is number[] => Array.isArray(saved) && saved[3] === 1

function putAwayJoker(game: Game): Game {
  const from = tableOf(game).piles.findIndex((pile) => pile.at(-1) === JOKER)
  return play(game, { from, count: 1, to: JOKER_HOME }) ?? game
}

/** 52枚が1枚ずつそろっているか。 */
function isDeck(cards: unknown): cards is number[] {
  return Array.isArray(cards) && cards.length === 52 && cards.toSorted((a, b) => a - b).every((card, i) => card === i)
}
