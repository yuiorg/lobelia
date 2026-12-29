import { expect, it } from 'vitest'
import { FIRST_FOOD, placeFood } from './food.ts'
import { BOARD, createSnake } from './snake.ts'
import type { Cell, Snake } from './snake.ts'

const start = createSnake()
const allCells: Cell[] = Array.from({ length: BOARD.columns * BOARD.rows }, (_, i) => ({
  x: i % BOARD.columns,
  y: Math.floor(i / BOARD.columns),
}))
const covering = (cells: Cell[]): Snake => ({ ...start, cells })

it('空いているすべてのマスに置かれ、ヘビの上には置かれない', () => {
  const freeCount = allCells.length - start.cells.length
  const placed = Array.from({ length: freeCount }, (_, i) => placeFood(start, [], (i + 0.5) / freeCount))
  const free = allCells.filter((cell) => !start.cells.some((part) => part.x === cell.x && part.y === cell.y))
  expect(placed).toEqual(free)
})

it('空きが1マスなら必ずそこに置き、空きがなければ置かない', () => {
  const [only, ...rest] = allCells
  expect(placeFood(covering(rest), [], 0)).toEqual(only)
  expect(placeFood(covering(rest), [], 0.999)).toEqual(only)
  expect(placeFood(covering(allCells), [], 0.5)).toBeNull()
})

it('障害物の上には置かれず、残りがすべて障害物なら置かない', () => {
  const [only, ...rest] = allCells.filter((cell) => !start.cells.some((part) => part.x === cell.x && part.y === cell.y))
  expect(placeFood(start, rest, 0.5)).toEqual(only)
  expect(placeFood(start, [only, ...rest], 0.5)).toBeNull()
})

it('最初のエサは、最初のヘビの正面にある', () => {
  expect(FIRST_FOOD.y).toBe(start.cells[0].y)
  expect(FIRST_FOOD.x).toBeGreaterThan(start.cells[0].x)
  expect(FIRST_FOOD.x).toBeLessThan(BOARD.columns)
})
