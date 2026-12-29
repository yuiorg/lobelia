import { ballOnPaddle, isLost, launchBall, moveBall } from './ball.ts'
import type { Ball } from './ball.ts'
import { createBlocks } from './blocks.ts'
import type { Block } from './blocks.ts'
import { FIELD, PADDLE, movePaddle } from './paddle.ts'
import type { Direction } from './paddle.ts'
import { STAGES } from './stages.ts'

export const LIVES = 3

/** ready: 発射待ち、playing: ボールが動いている、cleared: 面を消し終えた、completed: 最後の面まで消した、over: 残り数がなくなった */
export type Phase = 'ready' | 'playing' | 'cleared' | 'completed' | 'over'

export type Game = {
  phase: Phase
  /** 何面目か。0 から数える。 */
  stage: number
  paddleX: number
  ball: Ball
  blocks: readonly Block[]
  score: number
  /** 今のボールも含めた、残りのボールの数。 */
  lives: number
}

export function createGame(paddleX = (FIELD.width - PADDLE.width) / 2): Game {
  return startStage({ paddleX, score: 0, lives: LIVES }, 0)
}

/** 得点と残りのボールを引き継いで、その面を始める。 */
function startStage({ paddleX, score, lives }: Pick<Game, 'paddleX' | 'score' | 'lives'>, stage: number): Game {
  const blocks = createBlocks(STAGES[stage].rows)
  return { phase: 'ready', stage, paddleX, ball: ballOnPaddle(paddleX), blocks, score, lives }
}

/** クリックとスペースキー。発射待ちなら発射し、面を消し終えたら次の面へ進み、終わったあとなら最初からやり直す。 */
export function press(game: Game, angle: number): Game {
  if (game.phase === 'ready') {
    return { ...game, phase: 'playing', ball: launchBall(game.ball, angle, STAGES[game.stage].speed) }
  }
  if (game.phase === 'playing') return game
  if (game.phase === 'cleared') return startStage(game, game.stage + 1)
  return createGame(game.paddleX)
}

export function placePaddle(game: Game, paddleX: number): Game {
  return { ...game, paddleX, ball: game.phase === 'ready' ? ballOnPaddle(paddleX) : game.ball }
}

export function advance(current: Game, direction: Direction, seconds: number): Game {
  const game = placePaddle(current, movePaddle(current.paddleX, direction, seconds))
  if (game.phase !== 'playing') return game

  const { ball, blocks } = moveBall(game.ball, game.paddleX, game.blocks, seconds)
  const removed = game.blocks.filter((block) => !blocks.includes(block))
  const next = { ...game, ball, blocks, score: game.score + removed.reduce((sum, block) => sum + block.score, 0) }

  if (blocks.length === 0) return { ...next, phase: game.stage === STAGES.length - 1 ? 'completed' : 'cleared' }
  if (!isLost(ball)) return next
  const lives = game.lives - 1
  if (lives === 0) return { ...next, lives, phase: 'over' }
  return placePaddle({ ...next, lives, phase: 'ready' }, game.paddleX)
}
