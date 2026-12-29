import { BLOCK } from './blocks.ts'
import type { Block } from './blocks.ts'

const COLUMNS = 4
const ROWS = 2

export const PIECE = { width: BLOCK.width / COLUMNS, height: BLOCK.height / ROWS } as const

/** かけらが消えるまでの秒数。 */
export const PIECE_SECONDS = 0.5

/** かけらが落ちる加速度。 */
const GRAVITY = 700

/** 壊れたブロックのかけら。x と y は中央。life は 1 から始まり、0 になると消える。 */
export type Piece = { x: number; y: number; vx: number; vy: number; row: number; life: number }

/** ブロックを格子に分け、中央から外へ散らす。random は 0 以上 1 未満を返す。 */
export function breakBlock(block: Block, random: () => number): Piece[] {
  return Array.from({ length: COLUMNS * ROWS }, (_, i) => {
    const x = ((i % COLUMNS) + 0.5) * PIECE.width
    const y = (Math.floor(i / COLUMNS) + 0.5) * PIECE.height
    return {
      x: block.x + x,
      y: block.y + y,
      vx: (x - BLOCK.width / 2) * 5 + (random() - 0.5) * 80,
      vy: (y - BLOCK.height / 2) * 8 - 60 + (random() - 0.5) * 80,
      row: block.row,
      life: 1,
    }
  })
}

export function movePieces(pieces: readonly Piece[], seconds: number): Piece[] {
  return pieces
    .map((piece) => ({
      ...piece,
      x: piece.x + piece.vx * seconds,
      y: piece.y + piece.vy * seconds,
      vy: piece.vy + GRAVITY * seconds,
      life: piece.life - seconds / PIECE_SECONDS,
    }))
    .filter((piece) => piece.life > 0)
}
