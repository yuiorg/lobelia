import { BLOCK, offsetFrom } from './blocks.ts'
import type { Block } from './blocks.ts'
import { ENEMY } from './enemy.ts'
import type { Enemy } from './enemy.ts'
import { FIELD, PADDLE } from './paddle.ts'
import type { Paddle } from './paddle.ts'
import { WALL } from './wall.ts'
import type { Wall } from './wall.ts'

export const BALL = { radius: 8 } as const

/** バーの端に当たったときの跳ね返る角度。真上を 0 とする（ラジアン）。 */
export const MAX_BOUNCE_ANGLE = Math.PI / 3

/** 1回の計算で進める時間の上限（秒）。長いと、ボールがバーやブロックを通り抜ける。 */
const MAX_STEP = 1 / 240

export type Ball = { x: number; y: number; vx: number; vy: number }

/** 発射前のボール。バーの中央に載っている。 */
export function ballOnPaddle(paddle: Paddle): Ball {
  return { x: paddle.x + paddle.width / 2, y: PADDLE.y - BALL.radius, vx: 0, vy: 0 }
}

/** 真上から angle だけ傾けた向きへ、速さ speed で飛ばす。 */
export function launchBall(ball: Ball, angle: number, speed: number): Ball {
  return { ...ball, vx: speed * Math.sin(angle), vy: -speed * Math.cos(angle) }
}

export function isLost(ball: Ball): boolean {
  return ball.y - BALL.radius > FIELD.height
}

/** 前と後を比べて、バーで跳ね返したかを調べる。動く壁や敵はバーよりずっと上にあるので、高さで見分けられる。 */
export function bouncedOnPaddle(before: Ball, after: Ball): boolean {
  return before.vy > 0 && after.vy < 0 && after.y > PADDLE.y - 60
}

/** ボールを進める。当たったブロックは、返す blocks から除く。敵に当たったときは、返す enemy を null にする。 */
export function moveBall(
  ball: Ball,
  paddle: Paddle,
  blocks: readonly Block[],
  seconds: number,
  { walls = [], enemy = null }: { walls?: readonly Wall[]; enemy?: Enemy | null } = {},
): { ball: Ball; blocks: readonly Block[]; enemy: Enemy | null } {
  const steps = Math.ceil(seconds / MAX_STEP)
  let next = ball
  let rest = blocks
  let foe = enemy
  for (let i = 0; i < steps; i++) {
    next = step(next, paddle, seconds / steps)
    for (const wall of walls) next = bounceOnWall(next, wall)
    if (foe) {
      const offset = offsetFrom(next.x, next.y, foe, ENEMY)
      if (Math.hypot(offset.dx, offset.dy) < BALL.radius) {
        next = bounce(next, offset)
        foe = null
      }
    }
    const hit = nearestHit(next, rest)
    if (hit) {
      next = bounce(next, offsetFrom(next.x, next.y, hit, BLOCK))
      rest = rest.filter((block) => block !== hit)
    }
  }
  return { ball: next, blocks: rest, enemy: foe }
}

/** 同時に2つ以上に触れたときは、いちばん近い1つだけに当てる。 */
function nearestHit(ball: Ball, blocks: readonly Block[]): Block | undefined {
  let nearest: Block | undefined
  let shortest: number = BALL.radius
  for (const block of blocks) {
    const { dx, dy } = offsetFrom(ball.x, ball.y, block, BLOCK)
    const distance = Math.hypot(dx, dy)
    if (distance < shortest) {
      nearest = block
      shortest = distance
    }
  }
  return nearest
}

/** 横の面に当たれば左右、上下の面に当たれば上下の向きを変える。向きは必ず外側へそろえる。 */
function bounce(ball: Ball, { dx, dy }: { dx: number; dy: number }): Ball {
  if (Math.abs(dx) > Math.abs(dy)) return { ...ball, vx: Math.sign(dx) * Math.abs(ball.vx) }
  // 動く敵がボールに重なってきて、ボールの中心が中に入っていたときは、来た向きへ返す
  return { ...ball, vy: dy === 0 ? -ball.vy : Math.sign(dy) * Math.abs(ball.vy) }
}

/** 壁は消えずに動き続けるので、めり込んだ分を押し戻す。戻さないと、ボールが壁の中に取り残されることがある。 */
function bounceOnWall(ball: Ball, wall: Wall): Ball {
  const { dx, dy } = offsetFrom(ball.x, ball.y, wall, WALL)
  const distance = Math.hypot(dx, dy)
  if (distance >= BALL.radius) return ball
  if (distance === 0) {
    // 中心まで入っていたら、近いほうの上下の面から出す
    const above = ball.y < wall.y + WALL.height / 2
    const y = above ? wall.y - BALL.radius : wall.y + WALL.height + BALL.radius
    return bounce({ ...ball, y }, { dx: 0, dy: above ? -1 : 1 })
  }
  const push = BALL.radius / distance - 1
  return bounce({ ...ball, x: ball.x + dx * push, y: ball.y + dy * push }, { dx, dy })
}

function step(ball: Ball, paddle: Paddle, seconds: number): Ball {
  let { vx, vy } = ball
  let x = ball.x + vx * seconds
  let y = ball.y + vy * seconds

  // 壁。めり込んだ分は戻し、向きは必ず内側へそろえる
  if (x < BALL.radius) {
    x = BALL.radius
    vx = Math.abs(vx)
  } else if (x > FIELD.width - BALL.radius) {
    x = FIELD.width - BALL.radius
    vx = -Math.abs(vx)
  }
  if (y < BALL.radius) {
    y = BALL.radius
    vy = Math.abs(vy)
  }

  const next = { x, y, vx, vy }
  return hitsPaddle(next, paddle) ? bounceOnPaddle(next, paddle) : next
}

function hitsPaddle(ball: Ball, paddle: Paddle): boolean {
  // 上から落ちてきたときだけ跳ね返す。バーより下へ落ちたボールは拾えない
  if (ball.vy <= 0 || ball.y > PADDLE.y + PADDLE.height / 2) return false
  const dx = ball.x - Math.min(Math.max(ball.x, paddle.x), paddle.x + paddle.width)
  const dy = Math.max(PADDLE.y - ball.y, 0)
  return dx * dx + dy * dy <= BALL.radius * BALL.radius
}

/** 当たった場所が中央なら真上へ、端に近いほど外側へ飛ばす。速さは変えない。 */
function bounceOnPaddle(ball: Ball, paddle: Paddle): Ball {
  const half = paddle.width / 2
  const offset = Math.min(Math.max((ball.x - (paddle.x + half)) / half, -1), 1)
  const speed = Math.hypot(ball.vx, ball.vy)
  return launchBall({ ...ball, y: PADDLE.y - BALL.radius }, offset * MAX_BOUNCE_ANGLE, speed)
}
