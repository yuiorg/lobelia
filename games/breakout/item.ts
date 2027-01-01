import type { Block } from './blocks.ts'
import { BLOCK } from './blocks.ts'
import { FIELD, PADDLE } from './paddle.ts'
import type { Paddle } from './paddle.ts'

export const ITEM = { width: 40, height: 20, speed: 160 } as const

/** wide: バーが伸びる、multi: ボールが増える、blast: 当たったブロックの周りも壊れる、floor: 落ちたボールを1回だけ跳ね返す、life: 残りのボールが1つ増える */
export type ItemKind = 'wide' | 'multi' | 'blast' | 'floor' | 'life'

const KINDS: readonly ItemKind[] = ['wide', 'multi', 'blast', 'floor', 'life']

/**
 * 次に出るアイテムを、袋から1つ取り出す。袋が空なら、全種類を1つずつ入れて混ぜる。
 * こうすると、順番は毎回違っても、同じものばかりには偏らない。random は 0 以上 1 未満を返す。
 */
export function drawKind(bag: readonly ItemKind[], random: () => number): { kind: ItemKind; bag: readonly ItemKind[] } {
  const [kind, ...rest] = bag.length > 0 ? bag : shuffle(KINDS, random)
  return { kind, bag: rest }
}

function shuffle<T>(values: readonly T[], random: () => number): T[] {
  const result = [...values]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

/** 落ちてくる物。x と y は左上。 */
export type Falling = { x: number; y: number }
export type Item = Falling & { kind: ItemKind }

/** 壊したブロックの中央から落とす。 */
export function itemFrom(block: Block, kind: ItemKind): Item {
  return { x: block.x + (BLOCK.width - ITEM.width) / 2, y: block.y, kind }
}

/** アイテムや敵の弾を落とす。バーで取ったものは caught に入れる。画面の下へ出たものは、どちらにも入れない。 */
export function dropItems<T extends Falling>(
  items: readonly T[],
  paddle: Paddle,
  seconds: number,
  size: { width: number; height: number; speed: number } = ITEM,
): { items: readonly T[]; caught: readonly T[] } {
  const moved = items.map((item) => ({ ...item, y: item.y + size.speed * seconds }))
  return {
    items: moved.filter((item) => item.y < FIELD.height && !touchesPaddle(item, size, paddle)),
    caught: moved.filter((item) => touchesPaddle(item, size, paddle)),
  }
}

function touchesPaddle(item: Falling, size: { width: number; height: number }, paddle: Paddle): boolean {
  return (
    item.x < paddle.x + paddle.width &&
    item.x + size.width > paddle.x &&
    item.y < PADDLE.y + PADDLE.height &&
    item.y + size.height > PADDLE.y
  )
}
