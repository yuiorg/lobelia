import { FIELD } from './paddle.ts'

const LAYOUT = { columns: 8, top: 72, side: 16, gap: 8, height: 20 } as const

export const BLOCK = {
  width: (FIELD.width - LAYOUT.side * 2 - LAYOUT.gap * (LAYOUT.columns - 1)) / LAYOUT.columns,
  height: LAYOUT.height,
} as const

/** x と y は左上。row は上から数えた段で、色分けに使う。 */
export type Block = { x: number; y: number; row: number; score: number }

/** 得点は、いちばん下の段が 10 点で、1段上がるごとに 10 点増える。 */
export function createBlocks(rows: readonly string[]): Block[] {
  return rows.flatMap((cells, row) =>
    Array.from(cells).flatMap((cell, column) =>
      cell === '#'
        ? {
            x: LAYOUT.side + column * (BLOCK.width + LAYOUT.gap),
            y: LAYOUT.top + row * (BLOCK.height + LAYOUT.gap),
            row,
            score: (rows.length - row) * 10,
          }
        : [],
    ),
  )
}

/** ブロックの中でいちばん近い点から、(x, y) までのずれ。 */
export function offsetFromBlock(x: number, y: number, block: Block): { dx: number; dy: number } {
  return {
    dx: x - Math.min(Math.max(x, block.x), block.x + BLOCK.width),
    dy: y - Math.min(Math.max(y, block.y), block.y + BLOCK.height),
  }
}
