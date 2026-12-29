import { ballOnPaddle, isLost, launchBall, moveBall } from './ball.ts'
import type { Ball } from './ball.ts'
import { createBlocks, scoreOf } from './blocks.ts'
import type { Block } from './blocks.ts'
import { FIELD, PADDLE, movePaddle } from './paddle.ts'
import type { Direction } from './paddle.ts'

export const LIVES = 3

/** ready: 発射待ち、playing: ボールが動いている、cleared: 全部消した、over: 残り数がなくなった */
export type Phase = 'ready' | 'playing' | 'cleared' | 'over'

export type Game = {
  phase: Phase
  paddleX: number
  ball: Ball
  blocks: readonly Block[]
  score: number
  /** 今のボールも含めた、残りのボールの数。 */
  lives: number
}

export function createGame(paddleX = (FIELD.width - PADDLE.width) / 2): Game {
  return { phase: 'ready', paddleX, ball: ballOnPaddle(paddleX), blocks: createBlocks(), score: 0, lives: LIVES }
}

/** クリックとスペースキー。発射待ちなら発射し、終わったあとなら最初からやり直す。 */
export function press(game: Game, angle: number): Game {
  if (game.phase === 'ready') return { ...game, phase: 'playing', ball: launchBall(game.ball, angle) }
  if (game.phase === 'playing') return game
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
  const next = { ...game, ball, blocks, score: game.score + removed.reduce((sum, block) => sum + scoreOf(block), 0) }

  if (blocks.length === 0) return { ...next, phase: 'cleared' }
  if (!isLost(ball)) return next
  const lives = game.lives - 1
  if (lives === 0) return { ...next, lives, phase: 'over' }
  return placePaddle({ ...next, lives, phase: 'ready' }, game.paddleX)
}
