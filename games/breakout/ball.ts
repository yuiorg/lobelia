import { offsetFromBlock } from './blocks.ts'
import type { Block } from './blocks.ts'
import { FIELD, PADDLE } from './paddle.ts'
import type { Paddle } from './paddle.ts'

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

/** ボールを進める。当たったブロックは、返す blocks から除く。 */
export function moveBall(
  ball: Ball,
  paddle: Paddle,
  blocks: readonly Block[],
  seconds: number,
): { ball: Ball; blocks: readonly Block[] } {
  const steps = Math.ceil(seconds / MAX_STEP)
  let next = ball
  let rest = blocks
  for (let i = 0; i < steps; i++) {
    next = step(next, paddle, seconds / steps)
    const hit = nearestHit(next, rest)
    if (hit) {
      next = bounceOnBlock(next, hit)
      rest = rest.filter((block) => block !== hit)
    }
  }
  return { ball: next, blocks: rest }
}

/** 同時に2つ以上に触れたときは、いちばん近い1つだけに当てる。 */
function nearestHit(ball: Ball, blocks: readonly Block[]): Block | undefined {
  let nearest: Block | undefined
  let shortest: number = BALL.radius
  for (const block of blocks) {
    const { dx, dy } = offsetFromBlock(ball.x, ball.y, block)
    const distance = Math.hypot(dx, dy)
    if (distance < shortest) {
      nearest = block
      shortest = distance
    }
  }
  return nearest
}

/** 横の面に当たれば左右、上下の面に当たれば上下の向きを変える。向きは必ずブロックの外側へそろえる。 */
function bounceOnBlock(ball: Ball, block: Block): Ball {
  const { dx, dy } = offsetFromBlock(ball.x, ball.y, block)
  if (Math.abs(dx) > Math.abs(dy)) return { ...ball, vx: Math.sign(dx) * Math.abs(ball.vx) }
  return { ...ball, vy: Math.sign(dy) * Math.abs(ball.vy) }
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
