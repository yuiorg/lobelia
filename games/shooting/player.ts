import { FIELD } from './field.ts'
import type { Moving, Point } from './field.ts'

export const PLAYER = {
  /** 当たり判定の半径。見た目よりずっと小さく、弾のすき間を抜けられる。 */
  radius: 4,
  /** 端に寄っても機体が隠れない距離。 */
  margin: 18,
  /** キーで動かすときの、1秒に進む距離。 */
  speed: 280,
  /** Shiftキーを押している間の速さ。 */
  slowSpeed: 130,
}

/** 下に指を置く場所を残せるように、少し上から始める。 */
export const START: Point = { x: FIELD.width / 2, y: FIELD.height - 190 }

/** 弾を撃つ間隔（秒）。 */
export const SHOT_SECONDS = 0.1
export const SHOT = { speed: 840, radius: 5 }

/** 強さごとの弾。x は機体の中心からのずれ、angle は真上からの傾き（度）。 */
const SHOTS = [
  [{ x: 0, angle: 0 }],
  [-7, 7].map((x) => ({ x, angle: 0 })),
  [-1, 0, 1].map((side) => ({ x: side * 10, angle: side * 5 })),
  [-2, -1, 0, 1, 2].map((side) => ({ x: side * 7, angle: side * 6 })),
]

/** いちばん強い状態。1 から数える。 */
export const MAX_POWER = SHOTS.length

/** 子機の数の上限。1機目は右、2機目は左に付く。 */
export const MAX_HELPERS = 2

/** 子機の場所。 */
export const helpersAt = ({ x, y }: Point, count: number): Point[] =>
  [1, -1].slice(0, count).map((side) => ({ x: x + side * 32, y: y + 8 }))

/** 子機は、まっすぐ前へ1発ずつ撃つ。 */
export function shotsFrom({ x, y }: Point, power: number, helpers = 0): Moving[] {
  const extra = helpersAt({ x, y }, helpers).map((at) => ({ x: at.x, y: at.y - 10, vx: 0, vy: -SHOT.speed }))
  return [...SHOTS[power - 1].map((shot) => {
    const angle = (shot.angle * Math.PI) / 180
    return { x: x + shot.x, y: y - 16, vx: Math.sin(angle) * SHOT.speed, vy: -Math.cos(angle) * SHOT.speed }
  }), ...extra]
}

/** 画面からはみ出さない位置に直す。 */
export function clampToField({ x, y }: Point): Point {
  const clamp = (value: number, max: number) => Math.min(Math.max(value, PLAYER.margin), max - PLAYER.margin)
  return { x: clamp(x, FIELD.width), y: clamp(y, FIELD.height) }
}

/** キーの向きへ、seconds 秒で動く量。斜めでも速さは同じにする。 */
export function keyMove(dx: number, dy: number, slow: boolean, seconds: number): Point {
  const length = Math.hypot(dx, dy) || 1
  const distance = (slow ? PLAYER.slowSpeed : PLAYER.speed) * seconds
  return { x: (dx / length) * distance, y: (dy / length) * distance }
}
