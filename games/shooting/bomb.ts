import { STEP } from './field.ts'
import type { Point } from './field.ts'

/** 機体が一定の間隔で前へ撃ち出すボム。敵に触れるか、しばらく飛ぶと爆発し、範囲の中の敵を傷つけて弾を消す。 */
export type Bomb = Point & { /** 撃ち出してからの秒数。 */ age: number }

/** 撃ち出す間隔（秒）。 */
export const BOMB_SECONDS = 4
/** ボムの半径。 */
export const BOMB_RADIUS = 11
/** 爆発が、範囲の中の敵に与える傷。 */
export const BOMB_DAMAGE = 20
/** 1秒に進む距離と、敵に触れなくても爆発するまでの秒数。 */
const SPEED = 330
const FUSE_SECONDS = 0.85
/** 強さごとの、爆発の半径。 */
const REACHES = [95, 115, 135, 155]

/** いちばん強い状態。1 から数える。 */
export const MAX_BOMB_LEVEL = REACHES.length

export const reachOf = (level: number) => REACHES[level - 1]

export function flyBomb(bomb: Bomb) {
  bomb.age += STEP
  bomb.y -= SPEED * STEP
}

export const isBurnt = ({ age, y }: Bomb) => age >= FUSE_SECONDS || y < 40
