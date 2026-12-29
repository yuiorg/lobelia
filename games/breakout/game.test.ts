import { describe, expect, it } from 'vitest'
import { BALL, ballOnPaddle } from './ball.ts'
import { BLOCK } from './blocks.ts'
import { LIVES, advance, createGame, placePaddle, press } from './game.ts'
import type { Game } from './game.ts'
import { FIELD } from './paddle.ts'

/** ボールを画面の下へ落とす。 */
const drop = (game: Game) =>
  advance({ ...press(game, 0), ball: { x: 20, y: FIELD.height + 5, vx: 0, vy: BALL.speed } }, 0, 0.05)

/** 残りのブロックを1つにし、その真下からボールを当てる。 */
const hitOnly = (game: Game, index: number) => {
  const block = game.blocks[index]
  const ball = { x: block.x + BLOCK.width / 2, y: block.y + BLOCK.height + 15, vx: 0, vy: -BALL.speed }
  return advance({ ...game, phase: 'playing', blocks: [block], ball }, 0, 0.05)
}

describe('発射', () => {
  it('発射するまでは、ボールがバーと一緒に動く', () => {
    const game = placePaddle(createGame(), 50)
    expect(game.ball).toEqual(ballOnPaddle(50))
    expect(advance(game, 1, 0.1).ball.x).toBeGreaterThan(game.ball.x)
  })

  it('動いている間に押しても、何も変わらない', () => {
    const playing = press(createGame(), 0.3)
    expect(playing.phase).toBe('playing')
    expect(press(playing, 0)).toBe(playing)
  })
})

describe('得点', () => {
  it('いちばん下の段は 10 点、いちばん上の段は 50 点', () => {
    const game = createGame()
    expect(hitOnly(game, 39).score).toBe(10)
    expect(hitOnly(game, 0).score).toBe(50)
  })
})

describe('残り数', () => {
  it('落とすと1つ減り、得点と残りのブロックはそのままで、発射待ちに戻る', () => {
    const start = { ...createGame(), score: 120, blocks: createGame().blocks.slice(0, 7) }
    const game = drop(start)
    expect(game).toMatchObject({ phase: 'ready', lives: LIVES - 1, score: 120, ball: ballOnPaddle(start.paddleX) })
    expect(game.blocks).toHaveLength(7)
  })

  it('全部落とすと失敗になり、押すと最初から始まる', () => {
    let game = createGame()
    for (let i = 0; i < LIVES; i++) game = drop(game)
    expect(game).toMatchObject({ phase: 'over', lives: 0 })
    expect(advance(game, 0, 1).phase).toBe('over')
    expect(press({ ...game, score: 300 }, 0)).toEqual(createGame(game.paddleX))
  })
})

describe('クリア', () => {
  it('最後の1つを消すとクリアになり、押すと最初から始まる', () => {
    const game = hitOnly({ ...createGame(), score: 1150 }, 0)
    expect(game).toMatchObject({ phase: 'cleared', score: 1200, lives: LIVES })
    expect(press(game, 0)).toEqual(createGame(game.paddleX))
  })
})
