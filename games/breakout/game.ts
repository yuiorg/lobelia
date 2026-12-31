import { ballOnPaddle, bouncedOnPaddle, isLost, launchBall, moveBall } from './ball.ts'
import type { Ball } from './ball.ts'
import { createBlocks } from './blocks.ts'
import type { Block } from './blocks.ts'
import { ENEMY, ENEMY_WAIT, SHOT, createEnemy, moveEnemy } from './enemy.ts'
import type { Enemy } from './enemy.ts'
import { BLOCKS_PER_ITEM, dropItems, itemFrom } from './item.ts'
import type { Item } from './item.ts'
import { FIELD, PADDLE, movePaddle, resizePaddle } from './paddle.ts'
import type { Direction, Paddle } from './paddle.ts'
import { STAGES } from './stages.ts'
import { moveWall } from './wall.ts'
import type { Wall } from './wall.ts'

export const LIVES = 3

/** 全面クリアしたとき、残ったボール1つにつき足す得点。 */
export const BONUS_PER_LIFE = 500

/** アイテムを取ってから、バーが伸びている秒数。 */
export const WIDE_SECONDS = 12

/** 敵の弾に当たってから、バーが縮んでいる秒数。 */
export const NARROW_SECONDS = 6

/** ボールがバーに戻るまでに続けて壊すと、2つ目から 10 点ずつ増えるボーナスが付く。100 点で止まる。 */
export function comboBonus(combo: number): number {
  return Math.min(Math.max(combo - 1, 0), 10) * 10
}

/** ready: 発射待ち、playing: ボールが動いている、cleared: 面を消し終えた、completed: 最後の面まで消した、over: 残り数がなくなった */
export type Phase = 'ready' | 'playing' | 'cleared' | 'completed' | 'over'

export type Game = {
  phase: Phase
  /** 何面目か。0 から数える。 */
  stage: number
  paddle: Paddle
  /** バーが元の長さに戻るまでの秒数。伸びていなければ 0。 */
  wideSeconds: number
  /** 縮んだバーが元の長さに戻るまでの秒数。縮んでいなければ 0。 */
  narrowSeconds: number
  ball: Ball
  blocks: readonly Block[]
  /** 落ちてくる途中のアイテム。 */
  items: readonly Item[]
  walls: readonly Wall[]
  /** 今出ている敵。 */
  enemy: Enemy | null
  /** この面で、まだ出ていない敵の数。 */
  enemiesLeft: number
  /** 次の敵が出るまでの秒数。 */
  enemyWait: number
  /** 落ちてくる途中の、敵の弾。 */
  shots: readonly Item[]
  /** ボールがバーに戻るまでに、続けて壊したブロックと敵の数。 */
  combo: number
  score: number
  /** 今のボールも含めた、残りのボールの数。 */
  lives: number
}

export function createGame(paddle: Paddle = { x: (FIELD.width - PADDLE.width) / 2, width: PADDLE.width }): Game {
  return startStage({ paddle, score: 0, lives: LIVES }, 0)
}

/** 得点と残りのボールを引き継いで、その面を始める。 */
function startStage({ paddle, score, lives }: Pick<Game, 'paddle' | 'score' | 'lives'>, stage: number): Game {
  const { rows, walls = [], enemies = 0 } = STAGES[stage]
  const blocks = createBlocks(rows)
  return waitForLaunch({ stage, paddle, blocks, walls, enemy: null, enemiesLeft: enemies, enemyWait: ENEMY_WAIT, score, lives })
}

/** ボールをバーに載せる。バーは元の長さに戻し、落ちてくる途中のアイテムと弾は消す。 */
function waitForLaunch(
  game: Omit<Game, 'phase' | 'ball' | 'items' | 'shots' | 'wideSeconds' | 'narrowSeconds' | 'combo'>,
): Game {
  const paddle = resizePaddle(game.paddle, PADDLE.width)
  const cleared = { wideSeconds: 0, narrowSeconds: 0, items: [], shots: [], combo: 0 }
  return { ...game, ...cleared, phase: 'ready', paddle, ball: ballOnPaddle(paddle) }
}

/** クリックとスペースキー。発射待ちなら発射し、面を消し終えたら次の面へ進み、終わったあとなら最初からやり直す。 */
export function press(game: Game, angle: number): Game {
  if (game.phase === 'ready') {
    return { ...game, phase: 'playing', ball: launchBall(game.ball, angle, STAGES[game.stage].speed) }
  }
  if (game.phase === 'playing') return game
  if (game.phase === 'cleared') return startStage(game, game.stage + 1)
  return createGame(game.paddle)
}

export function placePaddle(game: Game, paddle: Paddle): Game {
  return { ...game, paddle, ball: game.phase === 'ready' ? ballOnPaddle(paddle) : game.ball }
}

export function advance(current: Game, direction: Direction, seconds: number): Game {
  const game = placePaddle(current, movePaddle(current.paddle, direction, seconds))
  if (game.phase !== 'playing') return game

  const { items, caught } = dropItems(game.items, game.paddle, seconds)
  const { items: shots, caught: shot } = dropItems(game.shots, game.paddle, seconds, SHOT)
  // 伸びるのと縮むのは、あとから起きたほうだけが効く。同時なら伸びるほうにする
  let wideSeconds = Math.max(game.wideSeconds - seconds, 0)
  let narrowSeconds = Math.max(game.narrowSeconds - seconds, 0)
  if (caught) [wideSeconds, narrowSeconds] = [WIDE_SECONDS, 0]
  else if (shot) [wideSeconds, narrowSeconds] = [0, NARROW_SECONDS]
  const paddle = resizePaddle(game.paddle, paddleWidth(wideSeconds, narrowSeconds))

  const walls = game.walls.map((wall) => moveWall(wall, seconds))
  const { enemy: movedEnemy, enemiesLeft, enemyWait, newShots } = advanceEnemy(game, seconds)
  const { ball, blocks, enemy } = moveBall(game.ball, paddle, game.blocks, seconds, { walls, enemy: movedEnemy })
  const removed = game.blocks.filter((block) => !blocks.includes(block))
  let combo = game.combo
  let score = game.score
  for (const { score: points } of movedEnemy && !enemy ? [...removed, ENEMY] : removed) {
    combo++
    score += points + comboBonus(combo)
  }
  if (bouncedOnPaddle(game.ball, ball)) combo = 0
  // この面で壊した数が BLOCKS_PER_ITEM の倍数になったブロックから、アイテムを落とす
  const total = createBlocks(STAGES[game.stage].rows).length
  const broken = total - game.blocks.length
  const dropped = removed.filter((_, i) => (broken + i + 1) % BLOCKS_PER_ITEM === 0).map(itemFrom)
  const next = {
    ...game,
    paddle,
    wideSeconds,
    narrowSeconds,
    ball,
    blocks,
    items: [...items, ...dropped],
    walls,
    enemy,
    enemiesLeft,
    enemyWait,
    shots: [...shots, ...newShots],
    combo,
    score,
  }

  if (blocks.length === 0) {
    if (game.stage < STAGES.length - 1) return { ...next, phase: 'cleared' }
    return { ...next, phase: 'completed', score: score + game.lives * BONUS_PER_LIFE }
  }
  if (!isLost(ball)) return next
  const lives = game.lives - 1
  if (lives === 0) return { ...next, lives, phase: 'over' }
  return waitForLaunch({ ...next, lives })
}

function paddleWidth(wideSeconds: number, narrowSeconds: number): number {
  if (wideSeconds > 0) return PADDLE.wideWidth
  return narrowSeconds > 0 ? PADDLE.narrowWidth : PADDLE.width
}

/** 敵を動かす。いなければ、待つ時間が過ぎたところで次の敵を出す。一度に出るのは1体だけ。 */
function advanceEnemy({ enemy, enemiesLeft, enemyWait }: Game, seconds: number) {
  if (enemy) {
    const { enemy: moved, shot } = moveEnemy(enemy, seconds)
    return { enemy: moved, enemiesLeft, enemyWait: ENEMY_WAIT, newShots: shot ? [shot] : [] }
  }
  const wait = enemyWait - seconds
  if (enemiesLeft === 0 || wait > 0) return { enemy, enemiesLeft, enemyWait: Math.max(wait, 0), newShots: [] }
  return { enemy: createEnemy(), enemiesLeft: enemiesLeft - 1, enemyWait: ENEMY_WAIT, newShots: [] }
}
