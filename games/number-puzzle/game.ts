import { randomAt, randomSeed } from '../../src/random.ts'
import type { Direction } from '../../src/swipe.ts'
import { addTile, createBoard, slide } from './board.ts'
import type { Board, Random, Size, Slide } from './board.ts'

/** 動かす前の盤面と得点と、そこから動かした向き。 */
export type Step = { board: Board; score: number; direction: Direction }

export type Game = {
  board: Board
  score: number
  /** 目指す数字を作ったあとも続けているか。 */
  continued: boolean
  /** 始めたときの最高得点。これを残す前に始めたゲームにはない。 */
  before?: number
  /** 新しく出る数字を決める種。何手目かだけで決まるので、戻してやり直しても、同じ向きなら同じ数字が出る。 */
  seed: number
  /** 古い順。ここにある手まで戻せる。 */
  history: readonly Step[]
  /** 戻した回数。戻しても減らない。 */
  undos: number
  /** 最後に動かせなくなった日。戻してから動かせなくなれば、その日に変わる。 */
  endedOn?: string
}

/** 1手で使う乱数の数。 */
const DRAWS = 2

export function createGame(size: Size, random: Random): Game {
  const board = createBoard(size, random)
  return { board, score: 0, continued: false, seed: randomSeed(random), history: [], undos: 0 }
}

/** 1回動かし、数字を1つ足す。何も動かなければ null。 */
export function play(game: Game, direction: Direction): { game: Game; result: Slide } | null {
  const { board, score, seed, history } = game
  const result = slide(board, direction)
  if (!result) return null
  return {
    game: {
      ...game,
      board: addTile(result.board, randomAt(seed, history.length * DRAWS)),
      score: score + result.gained,
      history: [...history, { board, score, direction }],
    },
    result,
  }
}

/** 1手戻し、戻した回数を増やす。戻せる手がなければ null。 */
export function undo(game: Game): Game | null {
  const last = game.history.at(-1)
  if (!last) return null
  return { ...game, board: last.board, score: last.score, history: game.history.slice(0, -1), undos: game.undos + 1 }
}
