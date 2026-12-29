import { describe, expect, it } from 'vitest'
import { type Board, neighbors, openCell, toggleFlag } from './board.ts'
import { eventBetween } from './events.ts'

/** 1行だけの盤面を作る。「*」が地雷 */
function row(text: string): Board {
  const size = { columns: text.length, rows: 1, mines: text.split('*').length - 1 }
  const cells = [...text].map((char, i) => ({
    mine: char === '*',
    count: neighbors(size, i).filter((n) => text[n] === '*').length,
    open: false,
    flagged: false,
  }))
  return { size, cells }
}

describe('eventBetween', () => {
  const board = row('...*.')

  it('数字だけが開いたときと、空白から広がったときを分ける', () => {
    expect(eventBetween(board, openCell(board, 2))).toBe('open')
    expect(eventBetween(board, openCell(board, 0))).toBe('spread')
  })

  it('旗を立てたときと外したときを分ける', () => {
    const flagged = toggleFlag(board, 3)
    expect(eventBetween(board, flagged)).toBe('flag')
    expect(eventBetween(flagged, board)).toBe('unflag')
  })

  it('終わった1手は、開いたことより失敗やクリアを優先する', () => {
    expect(eventBetween(board, openCell(board, 3))).toBe('exploded')
    const almost = openCell(board, 0)
    expect(eventBetween(almost, openCell(almost, 4))).toBe('cleared')
  })

  it('何も変わらなければ null', () => {
    expect(eventBetween(board, board)).toBeNull()
  })
})
