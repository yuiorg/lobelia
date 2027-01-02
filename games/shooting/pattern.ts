import type { Moving, Point } from './field.ts'

/**
 * 弾の撃ち方。
 * fan: 自機をねらって扇形に撃つ、ring: 全方向へ輪のように撃つ、spiral: 少しずつ向きを変えて渦のように撃つ
 */
export type Fire = {
  shape: 'fan' | 'ring' | 'spiral'
  /** 1回に撃つ数。 */
  count: number
  /** 撃つ間隔（秒）。 */
  every: number
  /** 弾が1秒に進む距離。 */
  speed: number
}

/** ボスの技。beam: 自機のいる場所に光線を予告して撃つ、rock: 岩を投げ落とす。count と every は弾と同じ。 */
export type Special = { shape: 'beam' | 'rock'; count: number; every: number }

export type Pattern = Fire | Special

/** 敵の弾の半径。 */
export const BULLET_RADIUS = 5

/** 扇形の、隣の弾との角度。 */
const FAN_GAP = (14 * Math.PI) / 180
/** 渦が、1回ごとに回る角度。 */
const SPIRAL_TURN = (13 * Math.PI) / 180

/** turn は、その撃ち方で何回目に撃つか。0 から数える。 */
export function bulletsOf({ shape, count, speed }: Fire, from: Point, target: Point, turn: number): Moving[] {
  const gap = shape === 'fan' ? FAN_GAP : (Math.PI * 2) / count
  const first = {
    fan: () => Math.atan2(target.y - from.y, target.x - from.x) - (gap * (count - 1)) / 2,
    // 1回おきに半分ずらし、同じ場所にいるだけではよけられないようにする
    ring: () => Math.PI / 2 + (turn % 2) * (gap / 2),
    spiral: () => Math.PI / 2 + turn * SPIRAL_TURN,
  }[shape]()
  return Array.from({ length: count }, (_, i) => {
    const angle = first + gap * i
    return { x: from.x, y: from.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed }
  })
}
