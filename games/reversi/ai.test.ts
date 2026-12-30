import { describe, expect, it } from 'vitest'
import { seededRandom } from '../../src/random.ts'
import { chooseMove } from './ai.ts'
import type { Level } from './ai.ts'
import { createGame, play } from './game.ts'
import { BLACK, WHITE, count, placeable } from './rules.ts'
import type { Board, Color } from './rules.ts'

/** 先手と後手を入れ替えながら対局させ、strong が勝った数を返す。置けないマスを選んだら失敗にする。 */
function winsOf(strong: Level, weak: Level, games: number): number {
  const random = seededRandom()
  let wins = 0
  for (let i = 0; i < games; i++) {
    const side: Color = i % 2 === 0 ? BLACK : WHITE
    let game = createGame()
    while (game.turn) {
      const next = play(game, chooseMove(game.board, game.turn, game.turn === side ? strong : weak, random))
      expect(next).not.toBeNull()
      game = next!
    }
    if (count(game.board, side) > count(game.board, -side as Color)) wins++
  }
  return wins
}

describe('強さ', () => {
  it('ふつうは、やさしいにほとんど勝つ', () => {
    expect(winsOf('normal', 'easy', 40)).toBeGreaterThanOrEqual(32)
  })

  it('つよいは、ふつうに勝つ', { timeout: 60_000 }, () => {
    expect(winsOf('hard', 'normal', 2)).toBe(2)
  })
})

/** 終わりまで総当たりで読んだときの、color から見た石の差。 */
function exact(board: Board, color: Color, cells = placeable(board, color)): number {
  const opponent = -color as Color
  if (cells.length === 0) {
    return placeable(board, opponent).length === 0 ? count(board, color) - count(board, opponent) : -exact(board, opponent)
  }
  return Math.max(...cells.map((cell) => -exact(put(board, color, cell), opponent)))
}

function put(board: Board, color: Color, cell: number): Board {
  return play({ moves: [], board, turn: color, passed: false }, cell)!.board
}

it('つよいは、残り7マスになったら、いちばん良い結果になる手を選ぶ', () => {
  const random = seededRandom()
  for (let i = 0; i < 20; i++) {
    let game = createGame()
    while (game.turn && count(game.board, BLACK) + count(game.board, WHITE) < 57) {
      const cells = placeable(game.board, game.turn)
      game = play(game, cells[Math.floor(random() * cells.length)])!
    }
    if (!game.turn) continue
    const { board, turn } = game
    const cell = chooseMove(board, turn, 'hard', random)
    expect(-exact(put(board, turn, cell), -turn as Color)).toBe(exact(board, turn))
  }
})
