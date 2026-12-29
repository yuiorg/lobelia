import { describe, expect, it } from 'vitest'
import {
  LEVELS,
  type Board,
  createBoard,
  isCleared,
  isExploded,
  neighbors,
  openAround,
  openCell,
  placeMines,
  remainingMines,
  toggleFlag,
} from './board.ts'

const BOARD = LEVELS.beginner

/** 地雷の位置を指定して盤面を作る。 */
function boardWith(columns: number, rows: number, mines: number[]): Board {
  const size = { columns, rows, mines: mines.length }
  const cells = Array.from({ length: columns * rows }, (_, i) => ({
    mine: mines.includes(i),
    count: neighbors(size, i).filter((n) => mines.includes(n)).length,
    open: false,
    flagged: false,
  }))
  return { size, cells }
}

const openIndexes = (board: Board) => board.cells.flatMap((cell, i) => (cell.open ? [i] : []))

describe('neighbors', () => {
  it('盤面の外や、反対側の端のマスを含めない', () => {
    const size = { columns: 4, rows: 3, mines: 0 }
    expect(neighbors(size, 0)).toEqual([1, 4, 5])
    expect(neighbors(size, 7)).toEqual([2, 3, 6, 10, 11])
    expect(neighbors(size, 5)).toEqual([0, 1, 2, 4, 6, 8, 9, 10])
  })
})

describe('placeMines', () => {
  it.each(Object.entries(LEVELS))('%s: どこから始めても、地雷の数が合い、最初のマスと周囲は安全', (_, size) => {
    for (let first = 0; first < size.columns * size.rows; first++) {
      const { cells } = placeMines(createBoard(size), first)
      expect(cells.filter((cell) => cell.mine)).toHaveLength(size.mines)
      expect([first, ...neighbors(size, first)].some((i) => cells[i].mine)).toBe(false)
    }
  })

  it('数字は周囲の地雷の数と一致する', () => {
    const { cells } = placeMines(createBoard(BOARD), 40)
    cells.forEach((cell, i) => {
      expect(cell.count).toBe(neighbors(BOARD, i).filter((n) => cells[n].mine).length)
    })
  })

  it('乱数が端の値でも、地雷の数が合う', () => {
    for (const value of [0, 1 - Number.EPSILON]) {
      const { cells } = placeMines(createBoard(BOARD), 0, () => value)
      expect(cells.filter((cell) => cell.mine)).toHaveLength(BOARD.mines)
    }
  })

  it('先に立てた旗を残す', () => {
    const { cells } = placeMines(toggleFlag(createBoard(BOARD), 5), 40)
    expect(cells.flatMap((cell, i) => (cell.flagged ? [i] : []))).toEqual([5])
  })

  it('地雷を置ききれない大きさはエラーにする', () => {
    expect(() => placeMines(createBoard({ columns: 3, rows: 3, mines: 1 }), 4)).toThrow(RangeError)
  })
})

describe('openCell', () => {
  // 5列×3行の中央の列に地雷を並べ、左右を分ける
  const wall = boardWith(5, 3, [2, 7, 12])

  it('数字のマスは、そのマスだけ開く', () => {
    expect(openIndexes(openCell(wall, 6))).toEqual([6])
  })

  it('空白のマスは、数字のマスに囲まれるところまでまとめて開く', () => {
    expect(openIndexes(openCell(wall, 0))).toEqual([0, 1, 5, 6, 10, 11])
  })

  it('元の盤面を書き換えない', () => {
    openCell(wall, 0)
    expect(openIndexes(wall)).toEqual([])
  })

  it('地雷を開いたときだけ、失敗になる', () => {
    expect(isExploded(openCell(wall, 0))).toBe(false)
    expect(isExploded(openCell(wall, 7))).toBe(true)
  })

  it('旗のマスは、直接でも、まとめて開くときでも開かない', () => {
    const flagged = toggleFlag(wall, 5)
    expect(openCell(flagged, 5)).toBe(flagged)
    expect(openIndexes(openCell(flagged, 0))).toEqual([0, 1, 6])
  })
})

describe('openAround', () => {
  // 1行目の左端だけが地雷。2行目の左から2番目の数字 1 を開いてある
  const opened = openCell(boardWith(4, 2, [0]), 5)

  it('旗の数が数字と同じなら、残りのマスを空白の先までまとめて開く', () => {
    expect(openIndexes(openAround(toggleFlag(opened, 0), 5))).toEqual([1, 2, 3, 4, 5, 6, 7])
  })

  it('旗の数が数字と違えば、何も開かない', () => {
    expect(openAround(opened, 5)).toBe(opened)
    const tooMany = [0, 1].reduce(toggleFlag, opened)
    expect(openAround(tooMany, 5)).toBe(tooMany)
  })

  it('旗の場所が間違っていれば、地雷も開く', () => {
    expect(isExploded(openAround(toggleFlag(opened, 1), 5))).toBe(true)
  })

  it('閉じたマスでは、何も開かない', () => {
    expect(openAround(opened, 1)).toBe(opened)
  })
})

describe('toggleFlag', () => {
  const board = boardWith(5, 3, [2, 7, 12])

  it('旗を立てると残りの地雷が減り、外すと戻る', () => {
    const flagged = toggleFlag(board, 2)
    expect(remainingMines(flagged)).toBe(2)
    expect(remainingMines(toggleFlag(flagged, 2))).toBe(3)
  })

  it('開いたマスには立てられない', () => {
    const opened = openCell(board, 6)
    expect(toggleFlag(opened, 6)).toBe(opened)
  })

  it('地雷より多く立てると、残りは負になる', () => {
    expect(remainingMines([0, 1, 5, 6].reduce(toggleFlag, board))).toBe(-1)
  })
})

describe('isCleared', () => {
  const board = boardWith(5, 3, [2, 7, 12])

  it('地雷のないマスをすべて開くと、旗がなくてもクリアになる', () => {
    const left = openCell(board, 0)
    expect(isCleared(left)).toBe(false)
    expect(isCleared(openCell(left, 4))).toBe(true)
  })

  it('地雷を開いたら、クリアにならない', () => {
    expect(isCleared([0, 4, 7].reduce(openCell, board))).toBe(false)
  })

  it('始める前の盤面は、クリアではない', () => {
    expect(isCleared(createBoard(BOARD))).toBe(false)
  })
})
