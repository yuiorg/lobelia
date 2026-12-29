import { ballOnPaddle, isLost, launchBall, moveBall } from './ball.ts'
import type { Ball } from './ball.ts'
import { createBlocks } from './blocks.ts'
import type { Block } from './blocks.ts'
import { BLOCKS_PER_ITEM, dropItems, itemFrom } from './item.ts'
import type { Item } from './item.ts'
import { FIELD, PADDLE, movePaddle, resizePaddle } from './paddle.ts'
import type { Direction, Paddle } from './paddle.ts'
import { STAGES } from './stages.ts'

export const LIVES = 3

/** 全面クリアしたとき、残ったボール1つにつき足す得点。 */
export const BONUS_PER_LIFE = 500

/** アイテムを取ってから、バーが伸びている秒数。 */
export const WIDE_SECONDS = 12

/** ready: 発射待ち、playing: ボールが動いている、cleared: 面を消し終えた、completed: 最後の面まで消した、over: 残り数がなくなった */
export type Phase = 'ready' | 'playing' | 'cleared' | 'completed' | 'over'

export type Game = {
  phase: Phase
  /** 何面目か。0 から数える。 */
  stage: number
  paddle: Paddle
  /** バーが元の長さに戻るまでの秒数。伸びていなければ 0。 */
  wideSeconds: number
  ball: Ball
  blocks: readonly Block[]
  /** 落ちてくる途中のアイテム。 */
  items: readonly Item[]
  score: number
  /** 今のボールも含めた、残りのボールの数。 */
  lives: number
}

export function createGame(paddle: Paddle = { x: (FIELD.width - PADDLE.width) / 2, width: PADDLE.width }): Game {
  return startStage({ paddle, score: 0, lives: LIVES }, 0)
}

/** 得点と残りのボールを引き継いで、その面を始める。 */
function startStage({ paddle, score, lives }: Pick<Game, 'paddle' | 'score' | 'lives'>, stage: number): Game {
  return waitForLaunch({ stage, paddle, blocks: createBlocks(STAGES[stage].rows), score, lives })
}

/** ボールをバーに載せる。バーは元の長さに戻し、落ちてくる途中のアイテムは消す。 */
function waitForLaunch(game: Pick<Game, 'stage' | 'paddle' | 'blocks' | 'score' | 'lives'>): Game {
  const paddle = resizePaddle(game.paddle, PADDLE.width)
  return { ...game, phase: 'ready', paddle, wideSeconds: 0, ball: ballOnPaddle(paddle), items: [] }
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
  const wideSeconds = caught ? WIDE_SECONDS : Math.max(game.wideSeconds - seconds, 0)
  const paddle = resizePaddle(game.paddle, wideSeconds > 0 ? PADDLE.wideWidth : PADDLE.width)

  const { ball, blocks } = moveBall(game.ball, paddle, game.blocks, seconds)
  const removed = game.blocks.filter((block) => !blocks.includes(block))
  const score = game.score + removed.reduce((sum, block) => sum + block.score, 0)
  // この面で壊した数が BLOCKS_PER_ITEM の倍数になったブロックから、アイテムを落とす
  const total = createBlocks(STAGES[game.stage].rows).length
  const broken = total - game.blocks.length
  const dropped = removed.filter((_, i) => (broken + i + 1) % BLOCKS_PER_ITEM === 0).map(itemFrom)
  const next = { ...game, paddle, wideSeconds, ball, blocks, items: [...items, ...dropped], score }

  if (blocks.length === 0) {
    if (game.stage < STAGES.length - 1) return { ...next, phase: 'cleared' }
    return { ...next, phase: 'completed', score: score + game.lives * BONUS_PER_LIFE }
  }
  if (!isLost(ball)) return next
  const lives = game.lives - 1
  if (lives === 0) return { ...next, lives, phase: 'over' }
  return waitForLaunch({ ...next, lives })
}
