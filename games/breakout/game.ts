import { ballOnPaddle, isLost, launchBall, moveBall, splitBall } from './ball.ts'
import type { Ball } from './ball.ts'
import { BLOCK, createBlocks, neighborsOf } from './blocks.ts'
import type { Block } from './blocks.ts'
import { comboBonus } from './combo.ts'
import { ENEMY_WAIT, SHOT, createEnemy, moveEnemy } from './enemy.ts'
import type { Enemy } from './enemy.ts'
import type { GameEvent } from './events.ts'
import { dropItems, drawKind, itemFrom } from './item.ts'
import type { Falling, Item, ItemKind } from './item.ts'
import { clearAngle } from './launch.ts'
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

/** 爆発のアイテムを1つ取ると、爆発する回数。 */
export const BLASTS = 3

/** 一度に動くボールの数の上限。 */
export const MAX_BALLS = 5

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
  /** 当たったブロックの周りも一緒に壊れる、残りの回数。 */
  blasts: number
  /** 落ちたボールを1回だけ跳ね返す床があるか。 */
  floor: boolean
  /**
   * 動いているボール。全部落とすと残り数が1つ減る。
   * 先頭が本体で、アイテムで増えた残りは分身。本体が落ちると、次の分身が本体になる。
   */
  balls: readonly Ball[]
  /** 本体がバーに戻るまでに、続けて壊したブロックの数。分身が壊した分も数える。 */
  combo: number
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

const NO_EFFECTS = { wideSeconds: 0, narrowSeconds: 0, blasts: 0, floor: false, combo: 0, items: [], shots: [] } as const

/** ボールをバーに載せる。バーは元の長さに戻し、落ちてくる途中のアイテムと弾は消す。 */
function waitForLaunch(
  game: Omit<Game, 'phase' | 'balls' | 'events' | keyof typeof NO_EFFECTS>,
  events: readonly GameEvent[] = [],
): Game {
  const paddle = resizePaddle(game.paddle, PADDLE.width)
  return { ...game, ...NO_EFFECTS, phase: 'ready', paddle, balls: [ballOnPaddle(paddle)], events }
}

/** クリックとスペースキー。発射待ちなら発射し、面を消し終えたら次の面へ進み、終わったあとなら最初からやり直す。 */
export function press(game: Game, angle: number): Game {
  if (game.phase === 'ready') {
    return launch(game, clearAngle(angle, (tried) => launch(game, tried)))
  }
  if (game.phase === 'playing') return { ...game, events: [] }
  if (game.phase === 'cleared') return startStage(game, game.stage + 1)
  return createGame(game.paddle)
}

function launch(game: Game, angle: number): Game {
  const { speed } = STAGES[game.stage]
  const balls = game.balls.map((ball) => launchBall(ball, angle, speed))
  return { ...game, phase: 'playing', balls, events: [{ type: 'launch' }] }
}

export function placePaddle(game: Game, paddle: Paddle): Game {
  return { ...game, paddle, balls: game.phase === 'ready' ? [ballOnPaddle(paddle)] : game.balls }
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
  const lives = game.lives + caught.filter((item) => item.kind === 'life').length
  const paddle = resizePaddle(game.paddle, paddleWidth(wideSeconds, narrowSeconds))

  const walls = game.walls.map((wall) => moveWall(wall, seconds))
  const { enemy: movedEnemy, enemiesLeft, enemyWait, newShots } = advanceEnemy(game, seconds)

  let { blocks, score, combo } = game
  let enemy = movedEnemy
  let blasts = has('blast') ? BLASTS : game.blasts
  let floor = game.floor || has('floor')
  const balls: Ball[] = []
  for (const [index, before] of (has('multi') ? split(game.balls) : game.balls).entries()) {
    const moved = moveBall(before, paddle, blocks, seconds, { walls, enemy, floor })
    let rest = moved.blocks
    const broken = blocks.filter((block) => !moved.blocks.includes(block))
    for (const block of [...broken]) {
      if (blasts === 0) break
      blasts--
      const around = neighborsOf(block, rest)
      rest = rest.filter((other) => !around.includes(other))
      broken.push(...around)
      events.push({ type: 'blast', x: block.x + BLOCK.width / 2, y: block.y + BLOCK.height / 2 })
    }
    for (const block of broken) {
      combo++
      score += block.score + comboBonus(combo)
      events.push({ type: 'break', block, combo })
      if (combo >= 2) events.push({ type: 'combo', combo })
    }
    // 敵は得点にもコンボにも数えない。得点は、面ごとに数の決まったブロックだけで競う
    if (enemy && !moved.enemy) events.push({ type: 'defeat', enemy })
    if (moved.hitWall) events.push({ type: 'wall' })
    if (moved.hitPaddle) {
      // 分身がバーに戻っても、コンボは続く
      if (index === 0) combo = 0
      events.push({ type: 'bounce' })
    }
    if (floor && !moved.floor) events.push({ type: 'floor' })
    ;({ enemy, floor } = moved)
    blocks = rest
    if (!isLost(moved.ball)) balls.push(moved.ball)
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
    blasts,
    floor,
    balls,
    combo,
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

/** 本体から、分身を2つ出す。 */
function split(balls: readonly Ball[]): Ball[] {
  const [first, ...rest] = balls
  const [, ...others] = splitBall(first)
  return [first, ...rest, ...others].slice(0, MAX_BALLS)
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
