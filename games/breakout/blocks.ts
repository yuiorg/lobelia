import { FIELD } from './paddle.ts'

const LAYOUT = { columns: 8, rows: 5, top: 72, side: 16, gap: 8, height: 20 } as const

export const BLOCK = {
  width: (FIELD.width - LAYOUT.side * 2 - LAYOUT.gap * (LAYOUT.columns - 1)) / LAYOUT.columns,
  height: LAYOUT.height,
} as const

/** x と y は左上。row は上から数えた段で、色分けに使う。 */
export type Block = { x: number; y: number; row: number }

export function createBlocks(): Block[] {
  return Array.from({ length: LAYOUT.rows * LAYOUT.columns }, (_, i) => {
    const row = Math.floor(i / LAYOUT.columns)
    return {
      x: LAYOUT.side + (i % LAYOUT.columns) * (BLOCK.width + LAYOUT.gap),
      y: LAYOUT.top + row * (BLOCK.height + LAYOUT.gap),
      row,
    }
  })
}

/** ブロックの中でいちばん近い点から、(x, y) までのずれ。 */
export function offsetFromBlock(x: number, y: number, block: Block): { dx: number; dy: number } {
  return {
    dx: x - Math.min(Math.max(x, block.x), block.x + BLOCK.width),
    dy: y - Math.min(Math.max(y, block.y), block.y + BLOCK.height),
  }
}

/** 上の段ほど高い。いちばん下の段が 10 点で、1段上がるごとに 10 点増える。 */
export function scoreOf(block: Block): number {
  return (LAYOUT.rows - block.row) * 10
}
