import type { Enemy } from './enemies.ts'
import type { Point } from './field.ts'

type Corner = readonly [x: number, y: number]

/** 絵を描く道具と、そのときのボスの様子。 */
type Scene = {
  context: CanvasRenderingContext2D
  /** 現れてからの秒数。羽や輪を動かすのに使う。 */
  age: number
  /** 残りの体力。0 から 1。 */
  health: number
  /** 自機のある向き。目と砲身を向ける。 */
  aim: number
  /** 弾が当たって光っているか。 */
  lit: boolean
}

const LINE = '#0d1630'

/** 弾が当たっている間は、白を混ぜて明るくする。 */
function tone(color: string, lit: boolean): string {
  if (!lit) return color
  const parts = [1, 3, 5].map((i) => Math.round(parseInt(color.slice(i, i + 2), 16) * 0.6 + 255 * 0.4))
  return `rgb(${parts.join(' ')})`
}

function plate({ context, lit }: Scene, corners: readonly Corner[], color: string) {
  context.beginPath()
  for (const [x, y] of corners) context.lineTo(x, y)
  context.closePath()
  context.fillStyle = tone(color, lit)
  context.fill()
  context.strokeStyle = LINE
  context.lineWidth = 2
  context.lineJoin = 'round'
  context.stroke()
}

/** 左右に同じ形を描く。angle は、付け根の pivot を中心に開く角度。 */
function pair(scene: Scene, corners: readonly Corner[], color: string, pivot: Corner = [0, 0], angle = 0) {
  const { context } = scene
  for (const side of [1, -1]) {
    context.save()
    context.scale(side, 1)
    context.translate(pivot[0], pivot[1])
    context.rotate(angle)
    plate(scene, corners, color)
    context.restore()
  }
}

function disc({ context, lit }: Scene, x: number, y: number, radius: number, color: string, outlined = true) {
  context.beginPath()
  context.arc(x, y, radius, 0, Math.PI * 2)
  context.fillStyle = tone(color, lit)
  context.fill()
  if (!outlined) return
  context.strokeStyle = LINE
  context.lineWidth = 2
  context.stroke()
}

/** 自機を目で追う核。体力が減るほど赤くなり、速く明滅する。 */
function core(scene: Scene, x: number, y: number, radius: number, color: string) {
  const { context, age, health, aim } = scene
  const beat = 0.5 + 0.5 * Math.sin(age * (health < 0.3 ? 7 : 2.5))
  const light = health < 0.3 ? '#ff5a4d' : color
  context.globalAlpha = 0.2 + beat * 0.2
  disc(scene, x, y, radius * 1.5, light, false)
  context.globalAlpha = 1
  disc(scene, x, y, radius, '#1b2442')
  const [eyeX, eyeY] = [x + Math.cos(aim) * radius * 0.28, y + Math.sin(aim) * radius * 0.28]
  disc(scene, eyeX, eyeY, radius * 0.62, light, false)
  disc(scene, eyeX, eyeY, radius * (0.24 + beat * 0.08), '#ffffff', false)
}

/** 自機へ向ける砲身。 */
function cannon(scene: Scene, x: number, y: number, color: string) {
  const { context, aim } = scene
  context.save()
  context.translate(x, y)
  context.rotate(aim)
  plate(scene, [[0, -5], [19, -4], [19, 4], [0, 5]], '#53617c')
  context.restore()
  disc(scene, x, y, 9, color)
}

/** 1面: 甲虫のような重い機体。羽を開け閉めする。 */
function beetle(scene: Scene) {
  const open = 0.1 + 0.1 * Math.sin(scene.age * 3)
  pair(scene, [[0, 0], [48, -22], [66, 4], [54, 40], [38, 16], [18, 24]], '#8e2f4c', [22, -14], open)
  pair(scene, [[0, 0], [34, -18], [48, 2], [34, 20], [10, 16]], '#c9506f', [20, -18], open * 0.5)
  // 前に突き出す角
  pair(scene, [[8, 26], [24, 30], [28, 58], [18, 48]], '#e9b872')
  plate(scene, [[0, -50], [26, -38], [36, -6], [28, 30], [12, 46], [-12, 46], [-28, 30], [-36, -6], [-26, -38]], '#d9647f')
  pair(scene, [[3, -44], [22, -34], [29, -8], [3, -14]], '#f08a9c')
  pair(scene, [[3, -10], [29, -4], [23, 24], [3, 14]], '#b8425f')
  pair(scene, [[40, -14], [54, -16], [54, -11], [40, -9]], '#ffd27a')
  cannon(scene, -44, 14, '#e9b872')
  cannon(scene, 44, 14, '#e9b872')
  core(scene, 0, 18, 15, '#ffd27a')
}

/** 2面: 岩の殻をかぶった蟹。はさみを開け閉めする。 */
function crab(scene: Scene) {
  const { age } = scene
  const snap = 0.18 + 0.18 * Math.sin(age * 2.4)
  // 足
  for (const i of [0, 1, 2]) {
    const swing = 0.1 * Math.sin(age * 4 + i * 1.6)
    pair(scene, [[0, -4], [26, -10], [44, 6], [40, 10], [24, -2], [0, 5]], '#8a5a3c', [26, -14 + i * 15], swing - 0.25 + i * 0.3)
  }
  // 腕と、上下に開くはさみ
  pair(scene, [[0, -6], [30, -2], [32, 8], [0, 8]], '#b5734a', [28, 20], 0.45)
  pair(scene, [[0, 0], [16, -14], [36, -6], [40, 6], [20, 2]], '#e0935a', [52, 38], 0.9 - snap)
  pair(scene, [[0, 0], [14, 14], [34, 10], [40, 0], [20, 2]], '#c97b46', [52, 38], 0.9 + snap)
  // 岩の殻
  plate(scene, [[-44, 6], [-50, -18], [-32, -42], [-8, -52], [18, -48], [42, -32], [50, -8], [42, 12], [0, 22]], '#8b7565')
  plate(scene, [[-32, -42], [-8, -52], [-4, -26], [-26, -16]], '#a8917f')
  plate(scene, [[18, -48], [42, -32], [26, -12], [6, -24]], '#9a8372')
  plate(scene, [[-26, -16], [-4, -26], [6, -24], [26, -12], [10, 4], [-14, 4]], '#77624f')
  plate(scene, [[-36, 8], [0, -2], [36, 8], [28, 32], [0, 42], [-28, 32]], '#d9824e')
  core(scene, 0, 20, 14, '#8ff0a8')
}

/** 3面: 回る輪の要塞。輪は渦の弾に合わせて回る。 */
function fortress(scene: Scene) {
  const { context, age } = scene
  const turning = (count: number, speed: number, paint: () => void) => {
    for (let i = 0; i < count; i++) {
      context.save()
      context.rotate(age * speed + (i * Math.PI * 2) / count)
      paint()
      context.restore()
    }
  }
  // 輪をつなぐ腕
  turning(4, 0.5, () => plate(scene, [[20, -5], [62, -4], [62, 4], [20, 5]], '#53617c'))
  // 外側の輪
  turning(8, 0.5, () => {
    context.beginPath()
    context.arc(0, 0, 70, -0.33, 0.33)
    context.arc(0, 0, 55, 0.33, -0.33, true)
    context.closePath()
    context.fillStyle = tone('#8a63c9', scene.lit)
    context.fill()
    context.strokeStyle = LINE
    context.lineWidth = 2
    context.stroke()
    disc(scene, 62.5, 0, 3.5, '#ffd27a', false)
  })
  // 外側の砲台
  turning(4, 0.5, () => {
    plate(scene, [[62, -10], [80, -6], [86, 0], [80, 6], [62, 10]], '#d9a5f2')
    disc(scene, 72, 0, 4.5, '#5b2f8f', false)
  })
  // 逆に回る内側の刃
  turning(6, -0.9, () => plate(scene, [[18, -12], [46, 0], [18, 12]], '#b98be6'))
  disc(scene, 0, 0, 29, '#6b46a8')
  disc(scene, 0, 0, 23, '#8a63c9')
  core(scene, 0, 0, 17, '#8ff0ff')
}

/** 4面: 光線を撃つ大砲を3つ並べた基地の番人。両側の板がゆっくり羽ばたく。 */
function sentinel(scene: Scene) {
  const { context, age } = scene
  const sway = 0.08 * Math.sin(age * 1.8)
  // 光を集める板
  for (const [y, color] of [[-24, '#1f6f86'], [6, '#2b8ca3']] as const) {
    pair(scene, [[0, -11], [50, -15], [54, 11], [0, 11]], color, [32, y], sway)
    pair(scene, [[14, -12], [17, -12], [17, 11], [14, 11]], '#8ff0ff', [32, y], sway)
    pair(scene, [[34, -13], [37, -13], [37, 11], [34, 11]], '#8ff0ff', [32, y], sway)
  }
  // 下向きの砲身。先が明滅する
  const glow = 0.5 + 0.5 * Math.sin(age * 5)
  for (const [x, length] of [[-26, 46], [26, 46], [0, 60]]) {
    plate(scene, [[x - 9, 10], [x + 9, 10], [x + 7, length], [x - 7, length]], '#53617c')
    plate(scene, [[x - 10, length - 8], [x + 10, length - 8], [x + 10, length], [x - 10, length]], '#8795b3')
    context.globalAlpha = 0.4 + glow * 0.6
    disc(scene, x, length, 5, '#ff4d6d', false)
    context.globalAlpha = 1
  }
  plate(scene, [[-20, -52], [20, -52], [40, -30], [40, 12], [24, 28], [-24, 28], [-40, 12], [-40, -30]], '#3c97a8')
  plate(scene, [[-16, -46], [16, -46], [28, -32], [-28, -32]], '#8be3ea')
  pair(scene, [[22, -24], [34, -24], [34, 8], [22, 18]], '#2a7485')
  // 頭の上の輪
  plate(scene, [[-3, -66], [3, -66], [3, -52], [-3, -52]], '#8795b3')
  disc(scene, 0, -68, 5, '#ffd27a')
  core(scene, 0, -6, 17, '#ff8fa3')
}

/** 5面: 翼を広げた竜のような機体。翼と尾がゆっくり波打つ。 */
function dragon(scene: Scene) {
  const { context, age } = scene
  // 後ろへ伸びる尾
  for (let i = 5; i >= 1; i--) {
    disc(scene, Math.sin(age * 2 - i * 0.6) * i * 3, -34 - i * 11, 13 - i * 1.8, i % 2 ? '#2f8f86' : '#e2b04a')
  }
  // 重なった翼。外側ほど遅れて動く
  for (const [i, color] of ['#1c5f66', '#2a7f80', '#3fa79c'].entries()) {
    const angle = 0.12 * Math.sin(age * 2 + i * 0.6) - 0.24 + i * 0.26
    const reach = 84 - i * 12
    pair(scene, [[0, -8], [reach * 0.6, -26], [reach, -10], [reach * 0.78, 2], [reach * 0.72, 20], [reach * 0.45, 8], [reach * 0.35, 24], [0, 14]], color, [14, -10], angle)
  }
  pair(scene, [[12, 10], [26, 22], [30, 56], [20, 40], [10, 34]], '#e2b04a')
  plate(scene, [[0, -46], [20, -30], [26, 2], [18, 34], [0, 54], [-18, 34], [-26, 2], [-20, -30]], '#4fc0b0')
  pair(scene, [[2, -38], [16, -26], [20, -2], [2, -8]], '#8be3d2')
  // 角
  pair(scene, [[8, -30], [22, -50], [34, -56], [26, -38], [18, -22]], '#ffe3a1')
  // 翼の付け根の核は、自機をねらう
  cannon(scene, -36, 4, '#e2b04a')
  cannon(scene, 36, 4, '#e2b04a')
  core(scene, 0, 8, 15, '#ffb347')
  context.strokeStyle = '#ffe3a1'
  context.lineWidth = 2
  context.beginPath()
  for (const side of [-1, 1]) {
    context.moveTo(side * 5, 32)
    context.lineTo(side * 11, 26)
  }
  context.stroke()
}

const ART = [beetle, crab, fortress, sentinel, dragon]

/** 体力が減るほど増える傷。 */
const CRACKS: readonly (readonly Corner[])[] = [
  [[-24, -30], [-15, -20], [-20, -11], [-10, -3]],
  [[26, -24], [17, -14], [23, -4], [13, 5]],
  [[-30, 8], [-20, 13], [-22, 24], [-11, 30]],
  [[8, -42], [3, -30], [11, -24], [5, -15]],
  [[30, 12], [20, 18], [23, 28], [12, 34]],
]

function wounds({ context, age, health }: Scene) {
  const count = Math.floor((1 - health) * (CRACKS.length + 1))
  context.lineCap = 'round'
  for (const [color, width] of [[LINE, 5], ['#ffb347', 1.5]] as const) {
    context.strokeStyle = color
    context.lineWidth = width
    context.beginPath()
    for (const crack of CRACKS.slice(0, count)) crack.forEach(([x, y], i) => (i ? context.lineTo(x, y) : context.moveTo(x, y)))
    context.stroke()
  }
  // 半分を切ると、傷から煙が昇る
  if (health >= 0.5) return
  context.fillStyle = '#c8cede'
  for (const [i, [[x, y]]] of CRACKS.slice(0, count).entries()) {
    const rise = (age * 0.8 + i * 0.37) % 1
    context.globalAlpha = 0.35 * (1 - rise)
    context.beginPath()
    context.arc(x + Math.sin(age * 3 + i) * 5, y - rise * 46, 5 + rise * 11, 0, Math.PI * 2)
    context.fill()
  }
  context.globalAlpha = 1
}

/** 面ごとのボスを描く。shift は、倒されて震えるときのずれ。 */
export function drawBoss(context: CanvasRenderingContext2D, boss: Enemy, stage: number, target: Point, shift: Point) {
  const scene: Scene = {
    context,
    age: boss.age,
    health: Math.max(boss.hp / boss.maxHp, 0),
    aim: Math.atan2(target.y - boss.y, target.x - boss.x),
    lit: boss.flash > 0,
  }
  context.save()
  context.translate(boss.x + shift.x, boss.y + shift.y)
  ART[stage](scene)
  wounds(scene)
  context.restore()
}
