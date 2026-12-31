import type { Block } from './blocks.ts'
import { BLOCK } from './blocks.ts'
import { FIELD, PADDLE } from './paddle.ts'
import type { Paddle } from './paddle.ts'

/** バーが伸びるアイテム。 */
export const ITEM = { width: 40, height: 18, speed: 160 } as const

/** ブロックをこの数だけ壊すごとに、アイテムが1つ落ちる。 */
export const BLOCKS_PER_ITEM = 8

/** x と y は左上。 */
export type Item = { x: number; y: number }

/** 壊したブロックの中央から落とす。 */
export function itemFrom(block: Block): Item {
  return { x: block.x + (BLOCK.width - ITEM.width) / 2, y: block.y }
}

/** アイテムや敵の弾を落とす。バーで取ったものと、画面の下へ出たものは、返す items から除く。 */
export function dropItems(
  items: readonly Item[],
  paddle: Paddle,
  seconds: number,
  kind: { width: number; height: number; speed: number } = ITEM,
): { items: readonly Item[]; caught: boolean } {
  const moved = items.map((item) => ({ ...item, y: item.y + kind.speed * seconds }))
  const rest = moved.filter((item) => !touchesPaddle(item, kind, paddle))
  return { items: rest.filter((item) => item.y < FIELD.height), caught: rest.length < moved.length }
}

function touchesPaddle(item: Item, size: { width: number; height: number }, paddle: Paddle): boolean {
  return (
    item.x < paddle.x + paddle.width &&
    item.x + size.width > paddle.x &&
    item.y < PADDLE.y + PADDLE.height &&
    item.y + size.height > PADDLE.y
  )
}
