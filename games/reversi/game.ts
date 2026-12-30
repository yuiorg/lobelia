import { BLACK, START, flipsOf, placeable } from './rules.ts'
import type { Board, Color } from './rules.ts'

/**
 * 対局の今の状態。moves は、はじめから置いたマス。
 * turn は次に置く色で、終わっていれば null。passed は、相手に置ける場所がなく、同じ色が続けて置くとき true。
 */
export type Game = { moves: readonly number[]; board: Board; turn: Color | null; passed: boolean }

export function createGame(): Game {
  return { moves: [], board: START, turn: BLACK, passed: false }
}

/** 石を置く。置けないマスなら null。 */
export function play({ moves, board, turn }: Game, cell: number): Game | null {
  if (!turn) return null
  const flips = flipsOf(board, turn, cell)
  if (flips.length === 0) return null
  const next = [...board]
  for (const changed of [cell, ...flips]) next[changed] = turn
  const opponent = -turn as Color
  const passed = placeable(next, opponent).length === 0
  const finished = passed && placeable(next, turn).length === 0
  return { moves: [...moves, cell], board: next, turn: finished ? null : passed ? turn : opponent, passed: passed && !finished }
}

/** はじめからたどる。置けないマスが混ざっていたら null。 */
export function replay(moves: readonly number[]): Game | null {
  let game: Game | null = createGame()
  for (const cell of moves) {
    game = play(game, cell)
    if (!game) return null
  }
  return game
}

/** color の人が、前に置く直前まで戻す。まだ置いていなければ null。 */
export function undo({ moves }: Game, color: Color): Game | null {
  for (let length = moves.length - 1; length >= 0; length--) {
    const before = replay(moves.slice(0, length))!
    if (before.turn === color) return before
  }
  return null
}
