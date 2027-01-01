import { BALL } from './ball.ts'
import { offsetFrom } from './blocks.ts'
import { advance } from './game.ts'
import type { Game } from './game.ts'
import { WALL } from './wall.ts'

const DEGREE = Math.PI / 180

/** 壁のすれすれも避ける。1回に進める時間が実際と少し違っても、当たらないようにするため。 */
const CLEARANCE = 4

const STEP = 1 / 60
const MAX_SECONDS = 5

/** 代わりに試す角度の大きさ。ふだんの 15〜35 度から始め、だめなら外れた角度も試す。 */
const DEGREES = [15, 20, 25, 30, 35, 10, 40, 45, 50, 5, 55, 60]

/**
 * 発射したボールが、最初のブロックに届く前に、動く壁に当たらない角度を選ぶ。
 * angle のままでよければ変えず、だめなら、近い角度から順に試す。launch は、その角度で発射したところを返す。
 */
export function clearAngle(angle: number, launch: (angle: number) => Game): number {
  const others = DEGREES.flatMap((degrees) => [degrees * DEGREE, -degrees * DEGREE])
  // 同じ側の、ふだんの角度を先に試す
  const side = (other: number) => (Math.sign(other) === Math.sign(angle) ? 0 : 1)
  const ordered = others.toSorted((a, b) => rangeOf(a) - rangeOf(b) || side(a) - side(b) || Math.abs(a - angle) - Math.abs(b - angle))
  return [angle, ...ordered].find((tried) => avoidsWalls(launch(tried))) ?? angle
}

const rangeOf = (angle: number) => DEGREES.indexOf(Math.round(Math.abs(angle) / DEGREE)) < 5 ? 0 : 1

/** 実際に進めてみて、何かを壊すかバーに戻るまでの間に、壁に近づかないか。 */
export function avoidsWalls(launched: Game, step = STEP, clearance = CLEARANCE): boolean {
  let game = launched
  for (let time = 0; time < MAX_SECONDS; time += step) {
    game = advance(game, 0, step)
    if (game.events.some(({ type }) => type === 'wall')) return false
    if (game.phase !== 'playing' || game.events.some(({ type }) => type === 'break' || type === 'bounce' || type === 'defeat')) return true
    const [ball] = game.balls
    const near = game.walls.some((wall) => {
      const { dx, dy } = offsetFrom(ball.x, ball.y, wall, WALL)
      return Math.hypot(dx, dy) < BALL.radius + clearance
    })
    if (near) return false
  }
  return true
}
