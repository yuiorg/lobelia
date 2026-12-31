import { describe, expect, it } from 'vitest'
import { BALL, MAX_BOUNCE_ANGLE, ballOnPaddle, isLost, launchBall, moveBall as moveAll, splitBall } from './ball.ts'
import type { Ball } from './ball.ts'
import { BLOCK, createBlocks } from './blocks.ts'
import type { Block } from './blocks.ts'
import { FIELD, PADDLE, centerPaddle, resizePaddle } from './paddle.ts'
import type { Paddle } from './paddle.ts'
import { STAGES } from './stages.ts'

const SPEED = 400

/** ブロックのない場所で動かす。 */
const moveBall = (ball: Ball, paddle: Paddle, seconds: number) => moveAll(ball, paddle, [], seconds).ball
const speedOf = (ball: Ball) => Math.hypot(ball.vx, ball.vy)
const paddle: Paddle = { x: 192, width: PADDLE.width }
const center = paddle.x + PADDLE.width / 2
const falling = (x: number): Ball => ({ x, y: PADDLE.y - 40, vx: 0, vy: SPEED })

describe('発射', () => {
  it('バーの中央から、決まった速さで上へ飛ぶ', () => {
    const ball = launchBall(ballOnPaddle(paddle), 0.3, SPEED)
    expect(ball.x).toBe(center)
    expect(ball.vy).toBeLessThan(0)
    expect(speedOf(ball)).toBeCloseTo(SPEED)
  })
})

describe('壁', () => {
  it('左右と上の壁で、内側へ跳ね返る', () => {
    const left = moveBall({ x: 10, y: 300, vx: -SPEED, vy: 0 }, paddle, 0.05)
    expect(left.vx).toBe(SPEED)
    const right = moveBall({ x: FIELD.width - 10, y: 300, vx: SPEED, vy: 0 }, paddle, 0.05)
    expect(right.vx).toBe(-SPEED)
    const top = moveBall({ x: 200, y: 10, vx: 0, vy: -SPEED }, paddle, 0.05)
    expect(top.vy).toBe(SPEED)
  })
})

describe('バー', () => {
  it('中央に当たると真上へ、端に当たるとその側へ飛ぶ。速さは変わらない', () => {
    const hit = (x: number) => moveBall(falling(x), paddle, 0.12)
    expect(hit(center).vx).toBeCloseTo(0)
    expect(hit(paddle.x + 5).vx).toBeLessThan(0)
    expect(hit(paddle.x + PADDLE.width - 5).vx).toBeGreaterThan(0)
    for (const x of [center, paddle.x + 5, paddle.x + PADDLE.width - 5]) {
      expect(hit(x).vy).toBeLessThan(0)
      expect(speedOf(hit(x))).toBeCloseTo(SPEED)
    }
  })

  it('伸びたバーは、伸びた端でも跳ね返す', () => {
    const wide = resizePaddle(paddle, PADDLE.wideWidth)
    const x = wide.x + 5
    expect(moveBall(falling(x), paddle, 0.12).vy).toBeGreaterThan(0)
    expect(moveBall(falling(x), wide, 0.12).vy).toBeLessThan(0)
  })

  it('1回に進む時間が長くても、通り抜けない', () => {
    expect(moveBall(falling(center), paddle, 0.2).vy).toBeLessThan(0)
  })

  it('外れると下へ落ちる', () => {
    const ball = moveBall(falling(paddle.x - 40), paddle, 0.5)
    expect(ball.vy).toBeGreaterThan(0)
    expect(isLost(ball)).toBe(true)
  })

  it('バーより下へ落ちたボールは、あとからバーを重ねても戻らない', () => {
    const ball = moveBall({ x: center, y: PADDLE.y + PADDLE.height, vx: 0, vy: SPEED }, paddle, 0.01)
    expect(ball.vy).toBeGreaterThan(0)
  })
})

describe('3つに分ける', () => {
  it.each([-60, -45, -10, 0, 25, 60])('%s 度のとき、速さを変えずに、横へ傾きすぎない3つの向きに分かれる', (degrees) => {
    for (const down of [1, -1]) {
      const { vx, vy } = launchBall({ x: 0, y: 0, vx: 0, vy: 0 }, (degrees * Math.PI) / 180, SPEED)
      const balls = splitBall({ x: 200, y: 300, vx, vy: vy * down })
      expect(new Set(balls.map((ball) => ball.vx.toFixed(1))).size).toBe(3)
      for (const ball of balls) {
        expect(speedOf(ball)).toBeCloseTo(SPEED)
        expect(Math.sign(ball.vy)).toBe(-down)
        expect(Math.abs(Math.atan2(ball.vx, Math.abs(ball.vy)))).toBeLessThanOrEqual(MAX_BOUNCE_ANGLE + 1e-9)
      }
    }
  })
})

it('突き抜けるボールは、向きを変えずに並んだブロックを続けて壊す', () => {
  const column = [0, 1, 2].map((row): Block => ({ x: 200, y: 200 + row * 28, row, score: 10, hasItem: false }))
  const ball = { x: 220, y: 300, vx: 0, vy: -SPEED }
  const result = moveAll(ball, paddle, column, 0.4, { pierce: true })
  expect(result.blocks).toEqual([])
  expect(result.ball).toMatchObject({ vx: 0, vy: -SPEED })
})

it('長く動かしても、壁の外へ出ず、速さも変わらない', () => {
  let ball = launchBall(ballOnPaddle(paddle), 0.4, SPEED)
  for (let i = 0; i < 60 * 120; i++) {
    // バーがボールを追いかけ、当たる場所を少しずつ変える
    const x = ball.x + Math.sin(i / 50) * 40
    ball = moveBall(ball, centerPaddle(paddle, x), 1 / 60)
    expect(ball.x).toBeGreaterThanOrEqual(BALL.radius)
    expect(ball.x).toBeLessThanOrEqual(FIELD.width - BALL.radius)
    expect(ball.y).toBeGreaterThanOrEqual(BALL.radius)
    expect(ball.y).toBeLessThanOrEqual(PADDLE.y)
    expect(speedOf(ball)).toBeCloseTo(SPEED)
  }
})

describe('ブロック', () => {
  const block: Block = { x: 200, y: 200, row: 0, score: 10, hasItem: false }
  const middleX = block.x + BLOCK.width / 2
  const middleY = block.y + BLOCK.height / 2
  const v = SPEED
  const hit = (ball: Ball) => moveAll(ball, paddle, [block], 0.1)

  it('上下の面では上下に、左右の面では左右に跳ね返り、ブロックが消える', () => {
    const cases: [Ball, Partial<Ball>][] = [
      [{ x: middleX, y: block.y + BLOCK.height + 20, vx: 0, vy: -v }, { vy: v }],
      [{ x: middleX, y: block.y - 20, vx: 0, vy: v }, { vy: -v }],
      [{ x: block.x - 20, y: middleY, vx: v, vy: 0 }, { vx: -v }],
      [{ x: block.x + BLOCK.width + 20, y: middleY, vx: -v, vy: 0 }, { vx: v }],
    ]
    for (const [ball, expected] of cases) {
      const result = hit(ball)
      expect(result.ball).toMatchObject(expected)
      expect(result.blocks).toEqual([])
    }
  })

  it('当たらなければ残る', () => {
    const result = hit({ x: 100, y: 230, vx: 0, vy: -v })
    expect(result.blocks).toEqual([block])
    expect(result.ball.vy).toBe(-v)
  })

  it('隣り合う2つの境目に当たっても、1つだけ消えて下へ戻る', () => {
    const pair: Block[] = [block, { x: block.x + BLOCK.width + 8, y: block.y, row: 0, score: 10, hasItem: false }]
    const x = block.x + BLOCK.width + 3
    const result = moveAll({ x, y: block.y + BLOCK.height + 15, vx: 0, vy: -v }, paddle, pair, 0.04)
    expect(result.blocks).toEqual([pair[1]])
    expect(result.ball.vy).toBe(v)
  })

  it.each(STAGES.map((stage, i) => ({ ...stage, name: `${i + 1}面` })))('$name は、打ち続けると全部消える', ({ rows, speed }) => {
    let ball = launchBall(ballOnPaddle(paddle), 0.4, speed)
    let blocks: readonly Block[] = createBlocks(rows)
    let frames = 0
    while (blocks.length > 0 && frames < 60 * 600) {
      const x = ball.x + Math.sin(frames / 50) * 40
      const next = moveAll(ball, centerPaddle(paddle, x), blocks, 1 / 240)
      expect(blocks.length - next.blocks.length).toBeLessThanOrEqual(1)
      ;({ ball, blocks } = next)
      expect(speedOf(ball)).toBeCloseTo(speed)
      frames++
    }
    expect(blocks).toHaveLength(0)
  })
})

it.each(STAGES.map((stage, i) => ({ ...stage, name: `${i + 1}面` })))('$name は、ブロックを壊さずに奥へ入れる道がある', ({ rows }) => {
  const blocks = createBlocks(rows)
  const top = Math.min(...blocks.map((block) => block.y))
  const bottom = Math.max(...blocks.map((block) => block.y + BLOCK.height))
  // 縦に何段か続くすき間を、ボールがどのブロックにも触れずに真上へ通り抜けられるか
  const depths = Array.from({ length: FIELD.width }, (_, x) => {
    if (x < BALL.radius || x > FIELD.width - BALL.radius) return 0
    const above = blocks.filter((b) => x + BALL.radius > b.x && x - BALL.radius < b.x + BLOCK.width)
    return bottom - Math.max(top, ...above.map((block) => block.y + BLOCK.height))
  })
  expect(Math.max(...depths)).toBeGreaterThan(BLOCK.height * 4)
})
