import { isInBeam } from './beam.ts'
import type { Beam } from './beam.ts'
import { ENEMIES } from './enemies.ts'
import type { Enemy } from './enemies.ts'
import { STEP, isNear } from './field.ts'
import type { Moving, Point } from './field.ts'
import { BULLET_RADIUS } from './pattern.ts'
import { SHOT, clampToField } from './player.ts'

/** 自機の周りを動き回る子機。 */
export type Helper = Point & {
  /** はじめに向かう側。1 は右、-1 は左。 */
  side: 1 | -1
  /** SPOTS の何番目へ向かっているか。 */
  turn: number
  /** 次の場所へ向かうまでの秒数。 */
  wait: number
}

export const MAX_HELPERS = 2
/** 当たり判定の半径。自機と同じく、見た目より小さい。 */
export const HELPER_RADIUS = 5

/** 順に向かう場所。自機からのずれで、反対側の子機は左右を逆にする。 */
const SPOTS: readonly Point[] = [
  { x: 40, y: 4 },
  { x: 62, y: -26 },
  { x: 24, y: -48 },
  { x: 52, y: 22 },
  { x: -18, y: 38 },
  { x: 30, y: 30 },
  { x: 68, y: -4 },
  { x: -26, y: -42 },
]
/** 同じ場所をめざす秒数。 */
const SPOT_SECONDS = 0.42
/** 1秒あたりに距離を縮める割合。大きいほどすばやい。 */
const QUICKNESS = 8

/** 空いている側に、自機から飛び出す子機を足す。2機が同時に同じ動きをしないように、順番をずらす。 */
export function addHelper(helpers: Helper[], { x, y }: Point) {
  const side = helpers.some((helper) => helper.side === 1) ? -1 : 1
  helpers.push({ x, y, side, turn: side === 1 ? 0 : 4, wait: SPOT_SECONDS })
}

export function moveHelper(helper: Helper, player: Point) {
  helper.wait -= STEP
  if (helper.wait <= 0) {
    helper.wait += SPOT_SECONDS
    helper.turn = (helper.turn + 1) % SPOTS.length
  }
  const spot = SPOTS[helper.turn]
  const goal = clampToField({ x: player.x + spot.x * helper.side, y: player.y + spot.y })
  helper.x += (goal.x - helper.x) * QUICKNESS * STEP
  helper.y += (goal.y - helper.y) * QUICKNESS * STEP
}

/** 子機は、まっすぐ前へ1発ずつ撃つ。 */
export const helperShot = ({ x, y }: Helper): Moving => ({ x, y: y - 10, vx: 0, vy: -SHOT.speed })

/** 子機に当たっている弾。 */
export const bulletOn = (helper: Helper, bullets: readonly Moving[]) =>
  bullets.find((bullet) => isNear(bullet, helper, BULLET_RADIUS + HELPER_RADIUS))

/** 光線か敵に当たっているか。 */
export const isCrushed = (helper: Helper, beams: readonly Beam[], enemies: readonly Enemy[]) =>
  beams.some((beam) => isInBeam(beam, helper)) ||
  enemies.some((enemy) => isNear(enemy, helper, ENEMIES[enemy.kind].radius * 0.8 + HELPER_RADIUS))
