import { expect, it } from 'vitest'
import { play, createGame } from './game.ts'
import type { Game } from './game.ts'
import { BLACK, CELLS, START, WHITE, canPlace, count, flipsOf, placeable } from './rules.ts'
import type { Board } from './rules.ts'

/** depth 手先までの、打ち方の数。 */
function countGames(game: Game, depth: number): number {
  if (depth === 0) return 1
  if (!game.turn) return 0
  return placeable(game.board, game.turn).reduce((total, cell) => total + countGames(play(game, cell)!, depth - 1), 0)
}

it('打ち方の数が、リバーシで知られている数と合う', () => {
  expect([1, 2, 3, 4, 5, 6].map((depth) => countGames(createGame(), depth))).toEqual([4, 12, 56, 244, 1396, 8200])
})

it('一直線の石をすべて裏返し、反対側に自分の石がない列は裏返さない', () => {
  const board: Board = CELLS.map((cell) => (cell === 7 || cell === 56 ? BLACK : [1, 2, 3, 4, 5, 6, 9, 18].includes(cell) ? WHITE : 0))
  expect(flipsOf(board, BLACK, 0)).toEqual([1, 2, 3, 4, 5, 6])
  // 端をまたいで、次の行とつながることはない
  expect(flipsOf(board, BLACK, 8)).toEqual([])
})

it('石のあるマスと、挟めないマスには置けない', () => {
  expect(flipsOf(START, BLACK, 27)).toEqual([])
  expect(flipsOf(START, BLACK, 0)).toEqual([])
  expect(canPlace(START, BLACK, 19)).toBe(true)
  expect(placeable(START, BLACK)).toEqual(CELLS.filter((cell) => flipsOf(START, BLACK, cell).length > 0))
  expect(count(START, WHITE)).toBe(2)
})
