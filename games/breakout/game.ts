import { ballOnPaddle, isLost, launchBall, moveBall, splitBall } from './ball.ts'
import type { Ball } from './ball.ts'
import { createBlocks } from './blocks.ts'
import type { Block } from './blocks.ts'
import { comboBonus } from './combo.ts'
import { ENEMY, ENEMY_WAIT, SHOT, createEnemy, moveEnemy } from './enemy.ts'
import type { Enemy } from './enemy.ts'
import type { GameEvent } from './events.ts'
import { dropItems, drawKind, itemFrom } from './item.ts'
import type { Falling, Item, ItemKind } from './item.ts'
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

/** アイテムを取ってから、ブロックを突き抜けている秒数。 */
export const PIERCE_SECONDS = 5

/** アイテムを取ってから、ボールが遅い秒数と、その間の速さの倍率。 */
export const SLOW_SECONDS = 10
const SLOW_RATE = 0.65

/** 一度に動くボールの数の上限。 */
export const MAX_BALLS = 5

/** combo は、バーに戻るまでに続けて壊したブロックと敵の数。ボールごとに数える。 */
export type GameBall = Ball & { combo: number }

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
  /** ブロックを突き抜ける残りの秒数。 */
  pierceSeconds: number
  /** ボールが遅い残りの秒数。 */
  slowSeconds: number
  /** 動いているボール。アイテムを取ると増え、全部落とすと残り数が1つ減る。 */
  balls: readonly GameBall[]
  blocks: readonly Block[]
  /** 落ちてくる途中のアイテム。 */
  items: readonly Item[]
  /** このあと出るアイテムの順番。空になったら混ぜ直す。 */
  bag: readonly ItemKind[]
  walls: readonly Wall[]
  /** 今出ている敵。 */
  enemy: Enemy | null
  /** この面で、まだ出ていない敵の数。 */
  enemiesLeft: number
  /** 次の敵が出るまでの秒数。 */
  enemyWait: number
  /** 落ちてくる途中の、敵の弾。 */
  shots: readonly Falling[]
  score: number
  /** 今のボールも含めた、残りのボールの数。 */
  lives: number
  /** この状態になるときに起きたこと。 */
  events: readonly GameEvent[]
}

export function createGame(paddle: Paddle = { x: (FIELD.width - PADDLE.width) / 2, width: PADDLE.width }): Game {
  return startStage({ paddle, score: 0, lives: LIVES, bag: [] }, 0)
}

/** 得点、残りのボール、アイテムの順番を引き継いで、その面を始める。 */
function startStage({ paddle, score, lives, bag }: Pick<Game, 'paddle' | 'score' | 'lives' | 'bag'>, stage: number): Game {
  const { rows, walls = [], enemies = 0 } = STAGES[stage]
  const blocks = createBlocks(rows)
  const enemy = { enemy: null, enemiesLeft: enemies, enemyWait: ENEMY_WAIT }
  return waitForLaunch({ stage, paddle, blocks, walls, ...enemy, score, lives, bag })
}

const NO_EFFECTS = { wideSeconds: 0, narrowSeconds: 0, pierceSeconds: 0, slowSeconds: 0, items: [], shots: [] } as const

/** ボールをバーに載せる。バーは元の長さに戻し、落ちてくる途中のアイテムと弾は消す。 */
function waitForLaunch(
  game: Omit<Game, 'phase' | 'balls' | 'events' | keyof typeof NO_EFFECTS>,
  events: readonly GameEvent[] = [],
): Game {
  const paddle = resizePaddle(game.paddle, PADDLE.width)
  return { ...game, ...NO_EFFECTS, phase: 'ready', paddle, balls: [readyBall(paddle)], events }
}

function readyBall(paddle: Paddle): GameBall {
  return { ...ballOnPaddle(paddle), combo: 0 }
}

/** クリックとスペースキー。発射待ちなら発射し、面を消し終えたら次の面へ進み、終わったあとなら最初からやり直す。 */
export function press(game: Game, angle: number): Game {
  if (game.phase === 'ready') {
    const { speed } = STAGES[game.stage]
    const balls = game.balls.map((ball) => ({ ...ball, ...launchBall(ball, angle, speed) }))
    return { ...game, phase: 'playing', balls, events: [{ type: 'launch' }] }
  }
  if (game.phase === 'playing') return { ...game, events: [] }
  if (game.phase === 'cleared') return startStage(game, game.stage + 1)
  return createGame(game.paddle)
}

export function placePaddle(game: Game, paddle: Paddle): Game {
  return { ...game, paddle, balls: game.phase === 'ready' ? [readyBall(paddle)] : game.balls }
}

/** random は、出るアイテムを決める乱数。0 以上 1 未満を返す。 */
export function advance(current: Game, direction: Direction, seconds: number, random: () => number = Math.random): Game {
  const game = placePaddle(current, movePaddle(current.paddle, direction, seconds))
  if (game.phase !== 'playing') return { ...game, events: [] }
  const events: GameEvent[] = []

  const { items, caught } = dropItems(game.items, game.paddle, seconds)
  const { items: shots, caught: hits } = dropItems(game.shots, game.paddle, seconds, SHOT)
  const has = (kind: ItemKind) => caught.some((item) => item.kind === kind)
  for (const { kind } of caught) events.push({ type: 'catch', kind })

  // 伸びるのと縮むのは、あとから起きたほうだけが効く。同時なら伸びるほうにする
  let wideSeconds = Math.max(game.wideSeconds - seconds, 0)
  let narrowSeconds = Math.max(game.narrowSeconds - seconds, 0)
  if (has('wide')) [wideSeconds, narrowSeconds] = [WIDE_SECONDS, 0]
  else if (hits.length > 0) {
    ;[wideSeconds, narrowSeconds] = [0, NARROW_SECONDS]
    events.push({ type: 'shrink' })
  }
  const pierceSeconds = has('pierce') ? PIERCE_SECONDS : Math.max(game.pierceSeconds - seconds, 0)
  const slowSeconds = has('slow') ? SLOW_SECONDS : Math.max(game.slowSeconds - seconds, 0)
  const lives = game.lives + caught.filter((item) => item.kind === 'life').length
  const paddle = resizePaddle(game.paddle, paddleWidth(wideSeconds, narrowSeconds))

  const walls = game.walls.map((wall) => moveWall(wall, seconds))
  const { enemy: movedEnemy, enemiesLeft, enemyWait, newShots } = advanceEnemy(game, seconds)

  let { blocks, score } = game
  let enemy = movedEnemy
  const balls: GameBall[] = []
  const ballSeconds = slowSeconds > 0 ? seconds * SLOW_RATE : seconds
  for (const before of has('multi') ? split(game.balls) : game.balls) {
    const moved = moveBall(before, paddle, blocks, ballSeconds, { walls, enemy, pierce: pierceSeconds > 0 })
    let { combo } = before
    const rest = moved.blocks
    for (const block of blocks.filter((block) => !rest.includes(block))) {
      combo++
      score += block.score + comboBonus(combo)
      events.push({ type: 'break', block, combo })
      if (combo >= 2) events.push({ type: 'combo', combo })
    }
    if (enemy && !moved.enemy) {
      combo++
      score += ENEMY.score + comboBonus(combo)
      events.push({ type: 'defeat', enemy, combo })
      if (combo >= 2) events.push({ type: 'combo', combo })
    }
    if (moved.hitWall) events.push({ type: 'wall' })
    if (moved.hitPaddle) {
      combo = 0
      events.push({ type: 'bounce' })
    }
    ;({ blocks, enemy } = moved)
    if (!isLost(moved.ball)) balls.push({ ...moved.ball, combo })
  }
  let { bag } = game
  const dropped: Item[] = []
  for (const block of game.blocks.filter((block) => block.hasItem && !blocks.includes(block))) {
    const drawn = drawKind(bag, random)
    dropped.push(itemFrom(block, drawn.kind))
    ;({ bag } = drawn)
  }

  const next: Game = {
    ...game,
    paddle,
    wideSeconds,
    narrowSeconds,
    pierceSeconds,
    slowSeconds,
    balls,
    blocks,
    items: [...items, ...dropped],
    bag,
    walls,
    enemy,
    enemiesLeft,
    enemyWait,
    shots: [...shots, ...newShots],
    score,
    lives,
    events,
  }

  if (blocks.length === 0) {
    const phase = game.stage < STAGES.length - 1 ? 'cleared' : 'completed'
    events.push({ type: phase })
    return { ...next, phase, score: phase === 'completed' ? score + lives * BONUS_PER_LIFE : score }
  }
  if (balls.length > 0) return next
  if (lives === 1) {
    events.push({ type: 'over' })
    return { ...next, lives: 0, phase: 'over' }
  }
  events.push({ type: 'lost' })
  return waitForLaunch({ ...next, lives: lives - 1 }, events)
}

/** 1つ目のボールを3つに分ける。分かれたボールのコンボは、最初から数える。 */
function split(balls: readonly GameBall[]): GameBall[] {
  const [first, ...rest] = balls
  const [, ...others] = splitBall(first)
  return [first, ...rest, ...others.map((ball) => ({ ...ball, combo: 0 }))].slice(0, MAX_BALLS)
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
