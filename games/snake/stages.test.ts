import { describe, expect, it } from 'vitest'
import { FIRST_FOOD } from './food.ts'
import { BOARD, createSnake } from './snake.ts'
import type { Cell } from './snake.ts'
import { STAGES, hitsWall, wallCells } from './stages.ts'
import type { Stage } from './stages.ts'

describe.each(Object.keys(STAGES) as Stage[])('面: %s', (stage) => {
  const walls = wallCells(stage)
  const isFree = ({ x, y }: Cell) =>
    x >= 0 && x < BOARD.columns && y >= 0 && y < BOARD.rows && !hitsWall({ x, y }, walls)
  const freeNeighbors = ({ x, y }: Cell) =>
    [{ x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 }].filter(isFree)
  const start = createSnake().cells[0]

  it('障害物は盤面の中にあり、重ならない', () => {
    for (const { x, y } of walls) {
      expect(x >= 0 && x < BOARD.columns && y >= 0 && y < BOARD.rows).toBe(true)
    }
    expect(new Set(walls.map(({ x, y }) => `${x},${y}`)).size).toBe(walls.length)
  })

  it('最初のヘビと、その行には障害物がない', () => {
    expect(walls.some((wall) => wall.y === start.y)).toBe(false)
    expect(isFree(FIRST_FOOD)).toBe(true)
  })

  it('空いているマスはすべて行き来でき、行き止まりがない', () => {
    const seen = new Set<string>()
    const queue = [start]
    while (queue.length > 0) {
      const cell = queue.pop()!
      const key = `${cell.x},${cell.y}`
      if (seen.has(key)) continue
      seen.add(key)
      expect(freeNeighbors(cell).length).toBeGreaterThanOrEqual(2)
      queue.push(...freeNeighbors(cell))
    }
    expect(seen.size).toBe(BOARD.columns * BOARD.rows - walls.length)
  })
})

it('障害物のマスに入ったときだけ、当たったと判定する', () => {
  const walls = wallCells('pillars')
  expect(hitsWall({ x: 3, y: 4 }, walls)).toBe(true)
  expect(hitsWall({ x: 4, y: 5 }, walls)).toBe(true)
  expect(hitsWall({ x: 5, y: 5 }, walls)).toBe(false)
  expect(hitsWall({ x: 3, y: 4 }, wallCells('open'))).toBe(false)
})
