import { expect, it } from 'vitest'
import { adjust } from './difficulty.ts'
import { bulletsOf } from './pattern.ts'
import type { Pattern } from './pattern.ts'

const from = { x: 200, y: 100 }
const target = { x: 200, y: 500 }
const pattern = (shape: Pattern['shape'], count: number): Pattern => ({ shape, count, every: 1, speed: 100 })

it('扇形は、真ん中の弾が自機へ向かい、左右に同じだけ広がる', () => {
  const [left, middle, right] = bulletsOf(pattern('fan', 3), from, target, 0)
  expect(middle.vx).toBeCloseTo(0)
  expect(middle.vy).toBeCloseTo(100)
  expect(left.vx).toBeCloseTo(-right.vx)
})

it('輪は、1回おきに弾のすき間の方向へずれる', () => {
  const angles = [0, 1, 2].map((turn) => {
    const { vx, vy } = bulletsOf(pattern('ring', 12), from, target, turn)[0]
    return (Math.atan2(vy, vx) * 180) / Math.PI
  })
  expect(angles.map(Math.round)).toEqual([90, 105, 90])
})

it('どの撃ち方でも、数と速さは指定のとおりになる', () => {
  for (const shape of ['fan', 'ring', 'spiral'] as const) {
    const bullets = bulletsOf(pattern(shape, 6), from, target, 3)
    expect(bullets).toHaveLength(6)
    for (const { vx, vy } of bullets) expect(Math.hypot(vx, vy)).toBeCloseTo(100)
  }
})

it('むずかしいほど弾が速く、多く、間隔が短い。1発だけのねらい撃ちは増えない', () => {
  const [easy, normal, hard] = (['easy', 'normal', 'hard'] as const).map((d) => adjust(pattern('ring', 10), d))
  for (const [a, b] of [[easy, normal], [normal, hard]]) {
    expect(a.speed).toBeLessThan(b.speed)
    expect(a.count).toBeLessThan(b.count)
    expect(a.every).toBeGreaterThan(b.every)
  }
  expect(adjust(pattern('fan', 1), 'hard').count).toBe(1)
  expect(adjust(pattern('fan', 3), 'hard').count).toBe(5)
})
