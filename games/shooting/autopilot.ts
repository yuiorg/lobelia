import { BEAM_HALF_WIDTH, isLit } from './beam.ts'
import { ENEMIES } from './enemies.ts'
import { STEP } from './field.ts'
import type { Point } from './field.ts'
import { createGame, movePlayer, step } from './game.ts'
import type { Game } from './game.ts'
import { BULLET_RADIUS } from './pattern.ts'
import { PLAYER, START, clampToField, keyMove } from './player.ts'

/** テストで使う自動操縦。ボムを使わず、キーで動ける速さだけでよけ、面が無理なく終えられるかを確かめる。 */
const DIRECTIONS = [-1, 0, 1].flatMap((x) => [-1, 0, 1].map((y) => ({ x, y })))
/** 何秒先まで、弾の動きを読むか。 */
const LOOK_AHEAD = Array.from({ length: 10 }, (_, i) => (i + 1) * 0.06)

function cost(game: Game, direction: Point, goal: Point): number {
  let danger = 0
  for (const seconds of LOOK_AHEAD) {
    const moved = keyMove(direction.x, direction.y, false, seconds)
    const at = clampToField({ x: game.player.x + moved.x, y: game.player.y + moved.y })
    const check = (x: number, y: number, radius: number) => {
      const gap = Math.hypot(x - at.x, y - at.y) - radius - PLAYER.radius
      if (gap < 14) danger += (gap < 3 ? 1000 : 14 - gap) / seconds
    }
    for (const { x, y, vx, vy } of game.bullets) check(x + vx * seconds, y + vy * seconds, BULLET_RADIUS)
    for (const beam of game.beams) {
      if (isLit({ ...beam, age: beam.age + seconds })) check(beam.x, at.y, BEAM_HALF_WIDTH)
    }
    for (const { kind, x, y, vx, vy } of game.enemies) {
      const fall = kind === 'scout' ? 160 : vy
      check(x + vx * seconds, y + fall * seconds, ENEMIES[kind].radius)
    }
  }
  const moved = keyMove(direction.x, direction.y, false, 0.1)
  const next = { x: game.player.x + moved.x, y: game.player.y + moved.y }
  return danger + Math.hypot(next.x - goal.x, next.y - goal.y) * 0.1
}

/** 落ちてくるアイテム、いちばん下の敵の順に、その真下をめざす。 */
function goalOf(game: Game): Point {
  const item = game.items.find(({ y }) => y > 250)
  if (item) return { x: item.x, y: Math.max(item.y, 420) }
  const enemy = game.enemies.reduce<Point | null>((low, e) => (e.y < 480 && (!low || e.y > low.y) ? e : low), null)
  return { x: enemy?.x ?? START.x, y: START.y }
}

export type Result = { game: Game; seconds: number; hurt: number; mostBullets: number }

/** 最後まで遊ばせる。thinkSteps は、次の動きを決め直す間隔。大きいほど反応が遅い。 */
export function autoplay(thinkSteps: number, endless = false): Result {
  const game = createGame()
  let direction: Point = { x: 0, y: 0 }
  let [steps, hurt, mostBullets] = [0, 0, 0]
  while (game.phase !== 'over' && game.phase !== 'completed') {
    if (steps * STEP > 900) throw new Error('15分たっても終わらない')
    if (steps++ % thinkSteps === 0) {
      const goal = goalOf(game)
      direction = DIRECTIONS.map((d) => ({ d, cost: cost(game, d, goal) })).reduce((a, b) => (b.cost < a.cost ? b : a)).d
    }
    movePlayer(game, keyMove(direction.x, direction.y, false, STEP))
    // 当たったときに自動で使われないよう、拾ったボムも捨てる
    game.bombs = 0
    if (step(game).some(({ type }) => type === 'hurt')) hurt++
    // 何回当たるかを最後まで数えるときは、残りを減らさない
    if (endless) game.lives = 3
    mostBullets = Math.max(mostBullets, game.bullets.length)
  }
  return { game, seconds: steps * STEP, hurt, mostBullets }
}
