import { describe, expect, it } from 'vitest'
import { SIZE, addTile, createBoard, slide } from './board.ts'
import type { Board, Random } from './board.ts'

/** 数字を並べた表から盤面を作る。0 は空きマス。 */
const boardOf = (rows: number[][]): Board =>
  rows.flatMap((row, y) => row.map((value, x) => ({ id: y * SIZE + x + 1, value, x, y }))).filter((tile) => tile.value > 0)

const rowsOf = (board: Board) =>
  Array.from({ length: SIZE }, (_, y) =>
    Array.from({ length: SIZE }, (_, x) => board.find((tile) => tile.x === x && tile.y === y)?.value ?? 0),
  )

const EMPTY = [0, 0, 0, 0]
const slideRow = (row: number[], direction: 'left' | 'right') =>
  rowsOf(slide(boardOf([row, EMPTY, EMPTY, EMPTY]), direction))[0]

/** 決まった値を順に返す乱数。 */
const sequence = (...values: number[]): Random => () => values.shift()!

describe('寄せて合わせる', () => {
  it('空きを詰めて端に寄せる', () => {
    expect(slideRow([0, 2, 0, 4], 'left')).toEqual([2, 4, 0, 0])
    expect(slideRow([2, 0, 4, 0], 'right')).toEqual([0, 0, 2, 4])
  })

  it('間が空いていても、同じ数字は合わさって2倍になる', () => {
    expect(slideRow([2, 0, 0, 2], 'left')).toEqual([4, 0, 0, 0])
  })

  it('間に別の数字があると合わさらない', () => {
    expect(slideRow([2, 4, 2, 0], 'left')).toEqual([2, 4, 2, 0])
  })

  it('1回の操作で合わさるのは1度だけ', () => {
    expect(slideRow([2, 2, 4, 0], 'left')).toEqual([4, 4, 0, 0])
    expect(slideRow([2, 2, 2, 2], 'left')).toEqual([4, 4, 0, 0])
  })

  it('3つ並ぶと、寄せる側の2つが合わさる', () => {
    expect(slideRow([2, 2, 2, 0], 'left')).toEqual([4, 2, 0, 0])
    expect(slideRow([2, 2, 2, 0], 'right')).toEqual([0, 0, 2, 4])
  })

  it('上下にも動く', () => {
    const board = boardOf([
      [2, 0, 0, 0],
      [2, 4, 0, 0],
      [0, 0, 0, 0],
      [8, 4, 0, 2],
    ])
    expect(rowsOf(slide(board, 'up'))).toEqual([[4, 8, 0, 2], [8, 0, 0, 0], EMPTY, EMPTY])
    expect(rowsOf(slide(board, 'down'))).toEqual([EMPTY, EMPTY, [4, 0, 0, 0], [8, 8, 0, 2]])
  })

  it('何も動かなければ、同じ盤面を返す', () => {
    const board = boardOf([[2, 4, 0, 0], EMPTY, EMPTY, EMPTY])
    expect(slide(board, 'left')).toBe(board)
    expect(slide(board, 'up')).toBe(board)
  })
})

describe('数字を足す', () => {
  it('空いているマスに、2か4を置く', () => {
    const board = boardOf([[2, 0, 4, 0], EMPTY, EMPTY, EMPTY])
    expect(rowsOf(addTile(board, sequence(0, 0.5)))[0]).toEqual([2, 2, 4, 0])
    expect(rowsOf(addTile(board, sequence(0.999, 0)))[3]).toEqual([0, 0, 0, 4])
  })

  it('番号は重ならない', () => {
    let board = createBoard(Math.random)
    for (let i = 0; i < 20; i++) board = addTile(slide(board, i % 2 ? 'left' : 'up'), Math.random)
    expect(new Set(board.map((tile) => tile.id)).size).toBe(board.length)
  })

  it('空きがなければそのまま返す', () => {
    const board = boardOf(Array.from({ length: SIZE }, () => [2, 4, 8, 16]))
    expect(addTile(board, Math.random)).toBe(board)
  })
})

it('最初は、別々のマスに数字が2つある', () => {
  const board = createBoard(sequence(0, 0.5, 0, 0.5))
  expect(rowsOf(board)[0]).toEqual([2, 2, 0, 0])
})
