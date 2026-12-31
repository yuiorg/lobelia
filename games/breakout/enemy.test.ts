import { describe, expect, it } from 'vitest'
import { ENEMY, SHOT_WAIT, createEnemy, moveEnemy } from './enemy.ts'
import { FIELD } from './paddle.ts'

describe('敵', () => {
  it('画面の外から入り、そのあとは画面の中を往復しながら、決まった間隔で弾を落とす', () => {
    let enemy = createEnemy()
    expect(enemy.x + ENEMY.width).toBeLessThanOrEqual(0)
    let shots = 0
    const directions = new Set<number>()
    for (let i = 0; i < 60 * 30; i++) {
      const moved = moveEnemy(enemy, 1 / 60)
      enemy = moved.enemy
      directions.add(Math.sign(enemy.vx))
      if (moved.shot) {
        shots++
        expect(moved.shot.x).toBeGreaterThan(0)
      }
      if (i > 60 * 2) {
        expect(enemy.x).toBeGreaterThan(0)
        expect(enemy.x + ENEMY.width).toBeLessThan(FIELD.width)
      }
    }
    expect(directions).toEqual(new Set([1, -1]))
    expect(shots).toBeGreaterThanOrEqual(30 / SHOT_WAIT - 1)
  })
})
