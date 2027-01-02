import { isInBeam } from './beam.ts'
import type { Beam } from './beam.ts'
import { ENEMIES } from './enemies.ts'
import type { Enemy } from './enemies.ts'
import { FIELD, STEP, isNear, move } from './field.ts'
import type { Moving, Point } from './field.ts'
import { BULLET_RADIUS } from './pattern.ts'
import { SHOT } from './player.ts'

/** 自機に付いてこず、画面の中を自分で動き回る子機。 */
export type Helper = Moving & {
  /** 主に動く側。1 は右半分、-1 は左半分。 */
  side: 1 | -1
  /** SPOTS の何番目へ向かっているか。 */
  turn: number
}

export const MAX_HELPERS = 2
/** 当たり判定の半径。自機と同じく、見た目より小さい。 */
export const HELPER_RADIUS = 5
/** 1秒に進む距離。ゆっくり動く敵と同じくらい。 */
export const HELPER_SPEED = 80
/** 向きを変えるすばやさ。小さいほど大回りになる。 */
const TURNING = 3
/** めざす場所にこれより近づいたら、次の場所へ向かう。 */
const ARRIVE_DISTANCE = 36
/** 次の場所を選ぶとき、自機からこれだけ離れた道を選ぶ。 */
const CLEARANCE = 75

/** 順に向かう場所。右側の子機のもので、左側の子機は左右を逆にする。敵の多い上のほうは避ける。 */
const SPOTS: readonly Point[] = [
  { x: 400, y: 500 },
  { x: 320, y: 390 },
  { x: 440, y: 430 },
  { x: 350, y: 610 },
  { x: 430, y: 640 },
  { x: 290, y: 430 },
  { x: 425, y: 360 },
  { x: 330, y: 520 },
]

const spotOf = ({ side }: Helper, turn: number): Point => {
  const { x, y } = SPOTS[turn]
  return { x: side === 1 ? x : FIELD.width - x, y }
}

/** 空いている側に子機を足す。2機が左右対称に動かないように、左側の子機は SPOTS を逆の順に回る。 */
export function addHelper(helpers: Helper[], player: Point) {
  const side = helpers.some((helper) => helper.side === 1) ? -1 : 1
  const helper: Helper = { ...player, vx: side * HELPER_SPEED, vy: 0, side, turn: side === 1 ? SPOTS.length - 1 : 5 }
  helper.turn = nextTurn(helper, player)
  helpers.push(helper)
}

/** from から to へまっすぐ進むとき、point にいちばん近づく距離。 */
function gapOnWay(from: Point, to: Point, point: Point): number {
  const [dx, dy] = [to.x - from.x, to.y - from.y]
  const along = ((point.x - from.x) * dx + (point.y - from.y) * dy) / (dx * dx + dy * dy || 1)
  const rate = Math.min(Math.max(along, 0), 1)
  return Math.hypot(from.x + dx * rate - point.x, from.y + dy * rate - point.y)
}

/** 今の自機のそばを通らずに行ける、次の場所。なければ、自機からいちばん遠い場所。 */
function nextTurn(helper: Helper, player: Point): number {
  const turns = SPOTS.slice(1).map((_, i) => (helper.turn + helper.side * (i + 1) + SPOTS.length) % SPOTS.length)
  const gap = (turn: number) => Math.hypot(spotOf(helper, turn).x - player.x, spotOf(helper, turn).y - player.y)
  return (
    turns.find((turn) => gapOnWay(helper, spotOf(helper, turn), player) > CLEARANCE) ??
    turns.reduce((far, turn) => (gap(turn) > gap(far) ? turn : far))
  )
}

/** 自機の場所は、行き先を選ぶときにだけ見る。動いている途中の自機には反応しない。 */
export function moveHelper(helper: Helper, player: Point) {
  if (isNear(helper, spotOf(helper, helper.turn), ARRIVE_DISTANCE)) helper.turn = nextTurn(helper, player)
  const spot = spotOf(helper, helper.turn)
  const angle = Math.atan2(spot.y - helper.y, spot.x - helper.x)
  helper.vx += (Math.cos(angle) * HELPER_SPEED - helper.vx) * TURNING * STEP
  helper.vy += (Math.sin(angle) * HELPER_SPEED - helper.vy) * TURNING * STEP
  move(helper)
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
