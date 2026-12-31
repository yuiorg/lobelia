import { FIELD } from './paddle.ts'

/** 左右に動く、壊れない壁。 */
export const WALL = { width: 112, height: 14 } as const

/** 画面の左右の端との間に、いつも空けておくすき間。ボールの直径 16 より広くし、ボールが挟まらないようにする。 */
export const WALL_MARGIN = 28

/** x と y は左上。vx は1秒に進む距離で、右向きが正。 */
export type Wall = { x: number; y: number; vx: number }

/** 端のすき間まで来たら、向きを変える。 */
export function moveWall({ x, y, vx }: Wall, seconds: number): Wall {
  const next = x + vx * seconds
  const max = FIELD.width - WALL_MARGIN - WALL.width
  if (next < WALL_MARGIN) return { x: WALL_MARGIN, y, vx: Math.abs(vx) }
  if (next > max) return { x: max, y, vx: -Math.abs(vx) }
  return { x: next, y, vx }
}
