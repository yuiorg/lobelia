import { FIELD } from './paddle.ts'

export const ENEMY = { width: 48, height: 32, speed: 70, score: 200 } as const

/** 敵が落とす弾。バーに当たると、しばらくバーが縮む。 */
export const SHOT = { width: 10, height: 18, speed: 200 } as const

/** 面を始めてから、または敵を倒してから、次の敵が出るまでの秒数。 */
export const ENEMY_WAIT = 4

/** 弾を落としてから、次の弾を落とすまでの秒数。 */
export const SHOT_WAIT = 3

const EDGE = 8
const CENTER_Y = 300
const SWING = 24

/** x と y は左上。age は出てからの秒数、shotWait は次の弾を落とすまでの秒数。 */
export type Enemy = { x: number; y: number; vx: number; age: number; shotWait: number }

/** 画面の左の外から入ってくる。 */
export function createEnemy(): Enemy {
  return { x: -ENEMY.width, y: CENTER_Y, vx: ENEMY.speed, age: 0, shotWait: SHOT_WAIT }
}

/** ゆらゆら上下しながら、左右へ往復する。弾を落としたときは、その位置を shot で返す。 */
export function moveEnemy(enemy: Enemy, seconds: number): { enemy: Enemy; shot: { x: number; y: number } | null } {
  const age = enemy.age + seconds
  const x = enemy.x + enemy.vx * seconds
  let vx = enemy.vx
  if (x > FIELD.width - EDGE - ENEMY.width) vx = -Math.abs(vx)
  else if (x < EDGE) vx = Math.abs(vx)
  const y = CENTER_Y + Math.sin(age * 1.5) * SWING

  const shotWait = enemy.shotWait - seconds
  if (shotWait > 0) return { enemy: { x, y, vx, age, shotWait }, shot: null }
  const shot = { x: x + (ENEMY.width - SHOT.width) / 2, y: y + ENEMY.height }
  return { enemy: { x, y, vx, age, shotWait: SHOT_WAIT }, shot }
}
