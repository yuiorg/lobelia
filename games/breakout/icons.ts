import { BLOCK } from './blocks.ts'
import { ITEM } from './item.ts'
import type { ItemKind } from './item.ts'

type Context = CanvasRenderingContext2D
type Point = [x: number, y: number]

/** 文字の代わりに使う絵。どれも (0, 0) が中央で、大きさは 24 ほど。 */
const ICONS = {
  /** 得点 */
  star(context: Context) {
    context.beginPath()
    for (let i = 0; i < 10; i++) {
      const angle = (i * Math.PI) / 5 - Math.PI / 2
      const radius = i % 2 === 0 ? 11 : 5
      context.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius)
    }
    fillRound(context)
  },
  /** 最高得点 */
  crown(context: Context) {
    path(context, [-10, 8], [-11, -6], [-5, 0], [0, -9], [5, 0], [11, -6], [10, 8])
    fillRound(context)
  },
  /** コンボの盛り上がり */
  flame(context: Context) {
    context.beginPath()
    context.moveTo(1, -12)
    context.bezierCurveTo(3, -5, 9, -3, 8, 4)
    context.bezierCurveTo(7, 13, -7, 13, -8, 4)
    context.bezierCurveTo(-8, 0, -6, -2, -5, -5)
    context.bezierCurveTo(-3, -4, -3, -2, -2, -1)
    context.bezierCurveTo(0, -4, 1, -8, 1, -12)
    context.fill()
  },
  /** 指でタップする */
  tap(context: Context) {
    context.lineWidth = 2
    context.beginPath()
    context.arc(0, -5, 7.5, Math.PI * 0.95, Math.PI * 2.05)
    context.stroke()
    hand(context, 0)
  },
  /** 指を左右にすべらせる */
  drag(context: Context) {
    context.lineWidth = 2
    context.beginPath()
    line(context, [-7, -9], [-13, -5], [-7, -1])
    line(context, [-13, -5], [-6, -5])
    line(context, [7, -9], [13, -5], [7, -1])
    line(context, [13, -5], [6, -5])
    context.stroke()
    hand(context, 0)
  },
  /** マウスのボタンを押す */
  click(context: Context) {
    mouse(context)
    context.beginPath()
    context.roundRect(-8, -11, 7, 10, [7, 0, 0, 0])
    context.fill()
  },
  /** マウスを左右に動かす */
  move(context: Context) {
    context.save()
    context.scale(0.8, 0.8)
    mouse(context)
    context.restore()
    context.beginPath()
    line(context, [-12, -4], [-16, 0], [-12, 4])
    line(context, [12, -4], [16, 0], [12, 4])
    context.stroke()
  },
  /** 発射 */
  up(context: Context) {
    context.lineWidth = 3
    context.beginPath()
    line(context, [-7, -3], [0, -10], [7, -3])
    line(context, [0, -10], [0, 10])
    context.stroke()
  },
  /** 次へ、再開 */
  play(context: Context) {
    path(context, [-6, -9], [9, 0], [-6, 9])
    fillRound(context)
  },
  pause(context: Context) {
    context.beginPath()
    context.roundRect(-8, -9, 6, 18, 2)
    context.roundRect(2, -9, 6, 18, 2)
    context.fill()
  },
  /** もう一度 */
  retry(context: Context) {
    context.lineWidth = 3
    context.beginPath()
    context.arc(0, 0, 8.5, -Math.PI * 0.2, Math.PI * 1.45)
    context.stroke()
    path(context, [-3, -14], [5, -8.5], [-3, -3])
    context.fill()
  },
  check(context: Context) {
    context.lineWidth = 4
    context.beginPath()
    line(context, [-8, 0], [-2, 6], [8, -6])
    context.stroke()
  },
  trophy(context: Context) {
    context.lineWidth = 2
    context.beginPath()
    context.arc(-7, -5, 4, Math.PI * 0.4, Math.PI * 1.6)
    context.stroke()
    context.beginPath()
    context.arc(7, -5, 4, -Math.PI * 0.6, Math.PI * 0.6)
    context.stroke()
    context.beginPath()
    context.moveTo(-7, -11)
    context.lineTo(7, -11)
    context.bezierCurveTo(7, -1, 4, 2, 0, 3)
    context.bezierCurveTo(-4, 2, -7, -1, -7, -11)
    context.rect(-1.5, 2, 3, 6)
    context.roundRect(-6, 7, 12, 4, 1.5)
    context.fill()
  },
  /** 目を回したボール。ゲームオーバー */
  dizzy(context: Context) {
    context.beginPath()
    context.arc(0, 0, 11, 0, Math.PI * 2)
    context.fill()
    context.strokeStyle = '#fff'
    context.lineWidth = 1.6
    context.beginPath()
    for (const x of [-4, 4]) {
      line(context, [x - 2, -4.5], [x + 2, -0.5])
      line(context, [x + 2, -4.5], [x - 2, -0.5])
    }
    context.moveTo(-3.5, 6.5)
    context.quadraticCurveTo(0, 2.5, 3.5, 6.5)
    context.stroke()
  },
  /** バーが伸びる: 左右に伸びる矢印 */
  wide(context: Context) {
    context.beginPath()
    line(context, [-7, -4], [-11, 0], [-7, 4])
    line(context, [-11, 0], [11, 0])
    line(context, [7, -4], [11, 0], [7, 4])
    context.stroke()
  },
  /** ボールが増える */
  multi(context: Context) {
    context.beginPath()
    for (const dx of [-9, 0, 9]) {
      context.moveTo(dx + 3.5, 0)
      context.arc(dx, 0, 3.5, 0, Math.PI * 2)
    }
    context.fill()
  },
  /** ブロックを突き抜ける: 板を通る矢印 */
  pierce(context: Context) {
    context.beginPath()
    line(context, [-11, 0], [11, 0])
    line(context, [6, -5], [11, 0], [6, 5])
    line(context, [-2, -6], [-2, 6])
    context.stroke()
  },
  /** ゆっくりになる: 時計 */
  slow(context: Context) {
    context.beginPath()
    context.arc(0, 0, 6, 0, Math.PI * 2)
    line(context, [0, -3], [0, 0], [3, 1.5])
    context.stroke()
  },
  /** 残りのボールが増える: ハート */
  life(context: Context) {
    context.beginPath()
    context.moveTo(0, 6)
    context.bezierCurveTo(-11, -1, -5, -9, 0, -3)
    context.bezierCurveTo(5, -9, 11, -1, 0, 6)
    context.fill()
  },
} satisfies Record<string, (context: Context) => void>

export type Icon = keyof typeof ICONS

export function drawIcon(context: Context, icon: Icon, x: number, y: number, color: string, scale = 1) {
  context.save()
  context.translate(x, y)
  context.scale(scale, scale)
  context.strokeStyle = color
  context.fillStyle = color
  context.lineWidth = 2
  context.lineCap = 'round'
  context.lineJoin = 'round'
  ICONS[icon](context)
  context.restore()
}

/** 色の付いた丸の中に、白い絵を描く。 */
export function drawBadge(context: Context, icon: Icon, x: number, y: number, color: string, radius: number) {
  context.fillStyle = color
  context.beginPath()
  context.arc(x, y, radius, 0, Math.PI * 2)
  context.fill()
  drawIcon(context, icon, x, y, '#fff', radius / 18)
}

/** 効き目ごとの色。敵の弾の赤とは、はっきり違う色にする。 */
export const ITEM_COLORS: Readonly<Record<ItemKind, string>> = {
  wide: '#17804f',
  multi: '#2563c9',
  pierce: '#7a3cc2',
  slow: '#0b7a86',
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

function line(context: Context, [x, y]: Point, ...rest: Point[]) {
  context.moveTo(x, y)
  for (const point of rest) context.lineTo(...point)
}

function path(context: Context, ...points: [Point, ...Point[]]) {
  context.beginPath()
  line(context, ...points)
  context.closePath()
}

/** 角を少し丸くして塗る。 */
function fillRound(context: Context) {
  context.closePath()
  context.fill()
  context.stroke()
}

/** 人差し指を立てた手。(x, -5) が指先。 */
function hand(context: Context, x: number) {
  context.beginPath()
  context.roundRect(x - 2.5, -7, 5, 16, 2.5)
  context.roundRect(x - 6.5, 3, 13, 10, [2.5, 4, 5, 5])
  context.fill()
}

function mouse(context: Context) {
  context.beginPath()
  context.roundRect(-8, -12, 16, 24, 7.5)
  context.moveTo(0, -12)
  context.lineTo(0, -2)
  context.stroke()
}
