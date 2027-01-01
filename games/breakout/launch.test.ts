import { describe, expect, it } from 'vitest'
import { createGame, placePaddle, press } from './game.ts'
import { avoidsWalls } from './launch.ts'
import { FIELD, PADDLE } from './paddle.ts'
import { STAGES } from './stages.ts'
import { WALL, WALL_MARGIN } from './wall.ts'

const DEGREE = Math.PI / 180
const walled = STAGES.flatMap(({ walls }, stage) => (walls ? [stage] : []))

const ready = (stage: number, paddleX: number) => {
  // 面を消したところから進め、その面の始まりにする
  const start = press({ ...createGame(), phase: 'cleared', stage: stage - 1 }, 0)
  return placePaddle(start, { x: paddleX, width: PADDLE.width })
}

describe('発射した最初のボール', () => {
  it.each(walled)('%s 番目の面でも、バーや壁がどこにあっても、ブロックに届く前に壁に当たらない', (stage) => {
    const right = FIELD.width - PADDLE.width
    const span = FIELD.width - WALL_MARGIN * 2 - WALL.width
    for (let paddleX = 0; paddleX <= right; paddleX += right / 8) {
      for (let shift = 0; shift < span; shift += span / 7) {
        for (const turn of [1, -1]) {
          const game = ready(stage, paddleX)
          // ミスのあとの打ち直しでは、壁は途中の位置にある
          const walls = game.walls.map((wall) => ({ ...wall, x: WALL_MARGIN + ((wall.x - WALL_MARGIN + shift) % span), vx: wall.vx * turn }))
          for (const angle of [25, -25]) {
            const launched = press({ ...game, walls }, angle * DEGREE)
            for (const step of [1 / 60, 1 / 30]) {
              expect(avoidsWalls(launched, step, 0), `${paddleX} ${shift} ${turn} ${angle}`).toBe(true)
            }
          }
        }
      }
    }
  })

  it('壁がじゃまにならなければ、角度を変えない', () => {
    const [ball] = press(createGame(), 20 * DEGREE).balls
    expect(Math.atan2(ball.vx, -ball.vy)).toBeCloseTo(20 * DEGREE)
  })
})
