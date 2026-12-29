import { BOARD, isSameCell } from './snake.ts'
import type { Cell, Snake } from './snake.ts'

/** 最初のエサ。まっすぐ進めば食べられる場所に置く。 */
export const FIRST_FOOD: Cell = { x: 15, y: BOARD.rows / 2 }

/**
 * ヘビも障害物もないマスから1つ選んで、次のエサを置く。空きがなければ null。
 * random は 0 以上 1 未満の数。
 */
export function placeFood(snake: Snake, walls: readonly Cell[], random: number): Cell | null {
  const free: Cell[] = []
  const occupied = [...snake.cells, ...walls]
  for (let y = 0; y < BOARD.rows; y++) {
    for (let x = 0; x < BOARD.columns; x++) {
      const cell = { x, y }
      if (!occupied.some((part) => isSameCell(part, cell))) free.push(cell)
    }
  }
  return free[Math.floor(random * free.length)] ?? null
}
