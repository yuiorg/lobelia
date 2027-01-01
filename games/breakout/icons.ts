import { drawIcon } from '../../src/icons.ts'
import { BLOCK } from './blocks.ts'
import { ITEM } from './item.ts'
import type { ItemKind } from './item.ts'

type Context = CanvasRenderingContext2D

/** 効き目ごとの色。敵の弾の赤とは、はっきり違う色にする。 */
export const ITEM_COLORS: Readonly<Record<ItemKind, string>> = {
  wide: '#17804f',
  multi: '#2563c9',
  blast: '#3a3550',
  floor: '#0b7a86',
  life: '#c93a78',
}

/** アイテム。色の付いたカプセルに、白い絵を描く。(x, y) が中央。 */
export function drawCapsule(context: Context, kind: ItemKind, x: number, y: number, scale = 1) {
  const [width, height] = [ITEM.width * scale, ITEM.height * scale]
  context.fillStyle = ITEM_COLORS[kind]
  context.beginPath()
  context.roundRect(x - width / 2, y - height / 2, width, height, height / 2)
  context.fill()
  drawIcon(context, kind, x, y, '#fff', scale)
}

/** アイテムの出るブロックの印。何が出るかは、壊すまで分からない。(x, y) がブロックの左上。 */
export function drawMystery(context: Context, x: number, y: number, color: string) {
  context.fillStyle = '#fff'
  context.beginPath()
  context.roundRect(x + 11, y + 2, BLOCK.width - 22, BLOCK.height - 4, 4)
  context.fill()
  context.fillStyle = color
  context.font = '900 17px sans-serif'
  context.textAlign = 'center'
  context.fillText('?', x + BLOCK.width / 2, y + 16)
}
