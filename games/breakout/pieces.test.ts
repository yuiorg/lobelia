import { describe, expect, it } from 'vitest'
import { BLOCK } from './blocks.ts'
import type { Block } from './blocks.ts'
import { PIECE_SECONDS, breakBlock, movePieces } from './pieces.ts'

const block: Block = { x: 100, y: 200, row: 2, score: 10, hasItem: false }
const pieces = breakBlock(block, () => 0.5)

describe('かけら', () => {
  it('ブロックの中から、左右の外側へ散る', () => {
    const center = block.x + BLOCK.width / 2
    for (const piece of pieces) {
      expect(piece.x).toBeGreaterThan(block.x)
      expect(piece.x).toBeLessThan(block.x + BLOCK.width)
      expect(Math.sign(piece.vx)).toBe(Math.sign(piece.x - center))
      expect(piece.row).toBe(block.row)
    }
  })

  it('だんだん下へ落ち、決まった時間で全部消える', () => {
    const later = movePieces(pieces, PIECE_SECONDS / 2)
    expect(later).toHaveLength(pieces.length)
    expect(later[0].vy).toBeGreaterThan(pieces[0].vy)
    expect(movePieces(later, PIECE_SECONDS)).toEqual([])
  })
})
