import { describe, expect, it } from 'vitest'
import { type Board, LEVELS, createBoard, neighbors, openCell, placeMines, toggleFlag } from './board.ts'
import { deduce, isSolvable, placeSolvableMines } from './solver.ts'

/** 「*」を地雷として、文字の並びから盤面を作る。 */
function boardFrom(...rows: string[]): Board {
  const text = rows.join('')
  const size = { columns: rows[0].length, rows: rows.length, mines: text.split('*').length - 1 }
  const cells = [...text].map((char, i) => ({
    mine: char === '*',
    count: neighbors(size, i).filter((n) => text[n] === '*').length,
    open: false,
    flagged: false,
  }))
  return { size, cells }
}

/** 結果が毎回同じになる乱数 */
function seeded(seed: number): () => number {
  let state = seed
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 2 ** 32
  }
}

const viewOf = (board: Board) => board.cells.map((cell) => (cell.open ? cell.count : null))

describe('deduce', () => {
  it('2つの数字を組み合わせて、1つずつではわからないマスを見つける', () => {
    // 2行目に 1 1 2 1 1 と並ぶ。どの数字も、1つだけでは地雷の場所が決まらない
    const board = openCell(boardFrom('.*.*.', '.....', '.....'), 12)
    const { safe, mines } = deduce(board.size, viewOf(board), new Set())
    expect(safe.sort()).toEqual([0, 2, 4])
    expect(mines.sort()).toEqual([1, 3])
  })

  it('決まると答えたマスは、必ず合っている', () => {
    const size = LEVELS.intermediate
    const random = seeded(1)
    for (let n = 0; n < 50; n++) {
      let board = openCell(placeMines(createBoard(size), 0, random), 0)
      const known = new Set<number>()
      for (;;) {
        const { safe, mines } = deduce(size, viewOf(board), known)
        if (safe.length + mines.length === 0) break
        expect(safe.some((i) => board.cells[i].mine)).toBe(false)
        expect(mines.every((i) => board.cells[i].mine)).toBe(true)
        for (const i of mines) known.add(i)
        board = safe.reduce(openCell, board)
      }
    }
  })
})

describe('isSolvable', () => {
  it('推理だけで最後まで開ける盤面を見分ける', () => {
    expect(isSolvable(boardFrom('.*.*.', '.....', '.....'), 12)).toBe(true)
  })

  it('最後が2択になる盤面は、解けないとみなす', () => {
    expect(isSolvable(boardFrom('..*', '...'), 0)).toBe(false)
  })

  it('数字だけではわからなくても、残りの地雷の数で決まれば解ける', () => {
    // 右端の列は、どの開いたマスとも接していない
    expect(isSolvable(boardFrom('..**', '..*.', '..**'), 0)).toBe(false)
    expect(isSolvable(boardFrom('..**', '..**', '..**'), 0)).toBe(true)
  })
})

describe('placeSolvableMines', () => {
  it.each(Object.entries(LEVELS))('%s: 中央から始めても角から始めても、解ける盤面になる', (_, size) => {
    const random = seeded(2)
    for (const first of [0, size.columns * (size.rows >> 1) + (size.columns >> 1)]) {
      const board = placeSolvableMines(createBoard(size), first, random)
      expect(board.cells.filter((cell) => cell.mine)).toHaveLength(size.mines)
      expect(isSolvable(board, first)).toBe(true)
    }
  })

  it('先に立てた旗を残し、旗の場所は地雷の置き方に影響しない', () => {
    const empty = createBoard(LEVELS.beginner)
    const flagged = placeSolvableMines(toggleFlag(empty, 5), 40, seeded(3))
    expect(flagged.cells.flatMap((cell, i) => (cell.flagged ? [i] : []))).toEqual([5])
    expect(toggleFlag(flagged, 5)).toEqual(placeSolvableMines(empty, 40, seeded(3)))
  })

  it('解ける盤面が見つからなくても、決めた回数で終わる', () => {
    // 地雷を置けるのが右端の2マスだけなので、必ず2択になる
    const size = { columns: 3, rows: 2, mines: 1 }
    const board = placeSolvableMines(createBoard(size), 0, Math.random, 5)
    expect(board.cells.filter((cell) => cell.mine)).toHaveLength(1)
  })
})
