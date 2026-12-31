import { BLOCK } from './blocks.ts'
import type { Block } from './blocks.ts'
import { ITEM } from './item.ts'
import type { Item, ItemKind } from './item.ts'

/** 色と、取ったときに出す文。敵の弾の赤とは、はっきり違う色にする。 */
export const ITEM_LOOKS: Readonly<Record<ItemKind, { color: string; text: string }>> = {
  wide: { color: '#17804f', text: 'バーが伸びた！' },
  multi: { color: '#2563c9', text: 'ボールが増えた！' },
  pierce: { color: '#7a3cc2', text: '突き抜けるボール！' },
  slow: { color: '#0b7a86', text: 'ボールがゆっくり！' },
  life: { color: '#c93a78', text: '残り +1' },
}

/** 高さ 12 ほどの絵。(x, y) が中央。 */
export function drawIcon(context: CanvasRenderingContext2D, kind: ItemKind, x: number, y: number, color: string) {
  context.save()
  context.translate(x, y)
  context.strokeStyle = color
  context.fillStyle = color
  context.lineWidth = 2
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.beginPath()
  if (kind === 'wide') {
    // 左右に伸びる矢印
    line(context, [-7, -4], [-11, 0], [-7, 4])
    line(context, [-11, 0], [11, 0])
    line(context, [7, -4], [11, 0], [7, 4])
    context.stroke()
  } else if (kind === 'multi') {
    for (const dx of [-9, 0, 9]) {
      context.moveTo(dx + 3.5, 0)
      context.arc(dx, 0, 3.5, 0, Math.PI * 2)
    }
    context.fill()
  } else if (kind === 'pierce') {
    // 板を突き抜ける矢印
    line(context, [-11, 0], [11, 0])
    line(context, [6, -5], [11, 0], [6, 5])
    line(context, [-2, -6], [-2, 6])
    context.stroke()
  } else if (kind === 'slow') {
    // 時計
    context.arc(0, 0, 6, 0, Math.PI * 2)
    line(context, [0, -3], [0, 0], [3, 1.5])
    context.stroke()
  } else {
    // ハート
    context.moveTo(0, 6)
    context.bezierCurveTo(-11, -1, -5, -9, 0, -3)
    context.bezierCurveTo(5, -9, 11, -1, 0, 6)
    context.fill()
  }
  context.restore()
}

function line(context: CanvasRenderingContext2D, [x, y]: [number, number], ...rest: [number, number][]) {
  context.moveTo(x, y)
  for (const point of rest) context.lineTo(...point)
}

/** 落ちてくるアイテム。色の付いたカプセルに、白い絵を描く。 */
export function drawItem(context: CanvasRenderingContext2D, { x, y, kind }: Item) {
  drawCapsule(context, kind, x, y)
}

export function drawCapsule(context: CanvasRenderingContext2D, kind: ItemKind, x: number, y: number) {
  context.fillStyle = ITEM_LOOKS[kind].color
  context.beginPath()
  context.roundRect(x, y, ITEM.width, ITEM.height, ITEM.height / 2)
  context.fill()
  drawIcon(context, kind, x + ITEM.width / 2, y + ITEM.height / 2, '#fff')
}

/** アイテムの出るブロックの印。白い窓の中に、出てくるアイテムの絵を見せる。 */
export function drawBlockMark(context: CanvasRenderingContext2D, { x, y }: Block, kind: ItemKind) {
  context.fillStyle = '#fff'
  context.beginPath()
  context.roundRect(x + 5, y + 2, BLOCK.width - 10, BLOCK.height - 4, 4)
  context.fill()
  drawIcon(context, kind, x + BLOCK.width / 2, y + BLOCK.height / 2, ITEM_LOOKS[kind].color)
}
