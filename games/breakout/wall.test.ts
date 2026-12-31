import { describe, expect, it } from 'vitest'
import { BALL, moveBall } from './ball.ts'
import { FIELD } from './paddle.ts'
import { WALL, WALL_MARGIN, moveWall } from './wall.ts'

const paddle = { x: 0, width: 96 }
const wall = { x: 200, y: 296, vx: 90 }

describe('動く壁', () => {
  it('左右に往復し、端にはボールが通れるすき間が残る', () => {
    let moving = wall
    const xs: number[] = []
    for (let i = 0; i < 60 * 20; i++) xs.push((moving = moveWall(moving, 1 / 60)).x)
    expect(Math.min(...xs)).toBe(WALL_MARGIN)
    expect(Math.max(...xs)).toBe(FIELD.width - WALL_MARGIN - WALL.width)
    expect(WALL_MARGIN).toBeGreaterThan(BALL.radius * 2)
  })

  it('上から当たれば上へ、下から当たれば下へ跳ね返る', () => {
    const hit = (y: number, vy: number) => moveBall({ x: 250, y, vx: 0, vy }, paddle, [], 0.05, { walls: [wall] }).ball
    expect(hit(wall.y - 15, 400).vy).toBe(-400)
    expect(hit(wall.y + WALL.height + 15, -400).vy).toBe(400)
  })

  it('ボールが中に入り込んでいても、外へ出す', () => {
    for (const y of [wall.y + 1, wall.y + WALL.height - 1]) {
      const { ball } = moveBall({ x: 250, y, vx: 100, vy: 1 }, paddle, [], 0.001, { walls: [wall] })
      expect(Math.abs(ball.y - (wall.y + WALL.height / 2))).toBeGreaterThanOrEqual(WALL.height / 2 + BALL.radius - 0.1)
    }
  })
})
