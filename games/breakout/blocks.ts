import { ITEM_LETTERS } from './item.ts'
import type { ItemKind } from './item.ts'
import { FIELD } from './paddle.ts'

const LAYOUT = { columns: 8, top: 72, side: 16, gap: 8, height: 20 } as const

export const BLOCK = {
  width: (FIELD.width - LAYOUT.side * 2 - LAYOUT.gap * (LAYOUT.columns - 1)) / LAYOUT.columns,
  height: LAYOUT.height,
} as const

/** x と y は左上。row は上から数えた段で、色分けに使う。item は、壊すと落ちてくるアイテム。 */
export type Block = { x: number; y: number; row: number; score: number; item: ItemKind | null }

/** 得点は、いちばん下の段が 10 点で、1段上がるごとに 10 点増える。 */
export function createBlocks(rows: readonly string[]): Block[] {
  return rows.flatMap((cells, row) =>
    Array.from(cells).flatMap((cell, column) =>
      cell !== '.'
        ? {
            x: LAYOUT.side + column * (BLOCK.width + LAYOUT.gap),
            y: LAYOUT.top + row * (BLOCK.height + LAYOUT.gap),
            row,
            score: (rows.length - row) * 10,
            item: ITEM_LETTERS[cell] ?? null,
          }
        : [],
    ),
  )
}

type Size = { width: number; height: number }

/** 左上が box、大きさが size の四角の中でいちばん近い点から、(x, y) までのずれ。 */
export function offsetFrom(x: number, y: number, box: { x: number; y: number }, size: Size): { dx: number; dy: number } {
  return {
    dx: x - Math.min(Math.max(x, box.x), box.x + size.width),
    dy: y - Math.min(Math.max(y, box.y), box.y + size.height),
  }
}
