import { describe, expect, it } from 'vitest'
import { seededRandom } from '../../src/random.ts'
import { ballOnPaddle } from './ball.ts'
import { BLOCK, createBlocks } from './blocks.ts'
import { ENEMY, ENEMY_WAIT, SHOT, createEnemy } from './enemy.ts'
import {
  BLASTS,
  BONUS_PER_LIFE,
  LIVES,
  NARROW_SECONDS,
  MAX_BALLS,
  WIDE_SECONDS,
  advance,
  createGame,
  placePaddle,
  press,
} from './game.ts'
import type { Game } from './game.ts'
import { ITEM } from './item.ts'
import type { ItemKind } from './item.ts'
import { FIELD, PADDLE, centerPaddle } from './paddle.ts'
import { STAGES } from './stages.ts'

const SPEED = 400
const paddleAt50 = { x: 50, width: PADDLE.width }

/** ボールを画面の下へ落とす。 */
const drop = (game: Game) =>
  advance({ ...press(game, 0), balls: [{ x: 20, y: FIELD.height + 5, vx: 0, vy: SPEED }] }, 0, 0.05)

/** 残りのブロックを1つにし、その真下からボールを当てる。 */
const hitOnly = (game: Game, index: number, combo = 0) => {
  const block = game.blocks[index]
  const ball = { x: block.x + BLOCK.width / 2, y: block.y + BLOCK.height + 15, vx: 0, vy: -SPEED }
  return advance({ ...game, phase: 'playing', blocks: [block], balls: [ball], combo }, 0, 0.05)
}

describe('発射', () => {
  it('発射するまでは、ボールがバーと一緒に動く', () => {
    const game = placePaddle(createGame(), paddleAt50)
    expect(game.balls).toEqual([ballOnPaddle(paddleAt50)])
    expect(advance(game, 1, 0.1).balls[0].x).toBeGreaterThan(game.balls[0].x)
  })

  it('動いている間に押しても、何も変わらない', () => {
    const playing = press(createGame(), 0.3)
    expect(playing.phase).toBe('playing')
    expect(press(playing, 0)).toEqual({ ...playing, events: [] })
  })
})

describe('得点', () => {
  it('いちばん下の段は 10 点、いちばん上の段は 50 点', () => {
    const game = createGame()
    expect(hitOnly(game, game.blocks.length - 1).score).toBe(10)
    expect(hitOnly(game, 0).score).toBe(50)
  })
})

describe('残り数', () => {
  it('落とすと1つ減り、得点と残りのブロックはそのままで、発射待ちに戻る', () => {
    const start = { ...createGame(), score: 120, blocks: createGame().blocks.slice(0, 7) }
    const game = drop(start)
    expect(game).toMatchObject({ phase: 'ready', lives: LIVES - 1, score: 120, balls: [ballOnPaddle(start.paddle)] })
    expect(game.blocks).toHaveLength(7)
  })

  it('全部落とすと失敗になり、押すと最初から始まる', () => {
    let game = createGame()
    for (let i = 0; i < LIVES; i++) game = drop(game)
    expect(game).toMatchObject({ phase: 'over', lives: 0 })
    expect(advance(game, 0, 1).phase).toBe('over')
    expect(press({ ...game, score: 300 }, 0)).toEqual(createGame(game.paddle))
  })
})

describe('面', () => {
  const lastStage = STAGES.length - 1

  it('全部消すとクリアになり、押すと得点と残り数を引き継いで次の面へ進む', () => {
    const cleared = hitOnly({ ...createGame(), score: 1150, lives: 2 }, 0)
    expect(cleared).toMatchObject({ phase: 'cleared', stage: 0, score: 1200 })
    const next = press(cleared, 0)
    expect(next).toMatchObject({ phase: 'ready', stage: 1, score: 1200, lives: 2 })
    expect(next.blocks.length).toBeGreaterThan(0)
  })

  it('面が進むほど、ボールが速くなる', () => {
    const speeds = STAGES.map((_, stage) => {
      const [ball] = press({ ...createGame(), stage }, 0.3).balls
      return Math.hypot(ball.vx, ball.vy)
    })
    expect(speeds).toEqual([...speeds].sort((a, b) => a - b))
    expect(speeds[0]).toBeLessThan(speeds[lastStage])
  })

  it('最後の面を消すと全面クリアになり、押すと1面から始まる', () => {
    const game = hitOnly({ ...createGame(), stage: lastStage, score: 2000 }, 0)
    expect(game.phase).toBe('completed')
    expect(press(game, 0)).toEqual(createGame(game.paddle))
  })

  it('全面クリアすると、残ったボールの数だけボーナスが付く。途中の面では付かない', () => {
    const scoreAt = (stage: number, lives: number) => hitOnly({ ...createGame(), stage, lives }, 0).score
    expect(scoreAt(lastStage, 3) - scoreAt(lastStage, 1)).toBe(BONUS_PER_LIFE * 2)
    expect(scoreAt(0, 3)).toBe(scoreAt(0, 1))
  })

  it('途中の面でゲームオーバーになっても、押すと1面から始まる', () => {
    let game: Game = { ...createGame(), stage: 1, lives: 1 }
    game = drop(game)
    expect(game.phase).toBe('over')
    expect(press(game, 0).stage).toBe(0)
  })
})

describe('アイテム', () => {
  /** ボールが上で跳ねている間に、アイテムがバーの真上まで落ちてきたところ。 */
  const aboutToCatch = (kind: ItemKind = 'wide'): Game => {
    const game = createGame()
    const items = [{ x: game.paddle.x, y: PADDLE.y - ITEM.height - 1, kind }]
    return { ...game, phase: 'playing', balls: [{ x: 20, y: 400, vx: 0, vy: 0 }], items }
  }
  const run = (game: Game, seconds: number) => {
    for (let i = 0; i < seconds * 20; i++) game = advance(game, 0, 1 / 20)
    return game
  }

  it('? のブロックを壊すと、袋の先頭のアイテムが落ちる。ほかのブロックからは落ちない', () => {
    const start: Game = { ...createGame(), bag: ['floor', 'multi'] }
    const index = start.blocks.findIndex((block) => block.hasItem)
    const { items, bag } = hitOnly(start, index)
    expect(items).toMatchObject([{ kind: 'floor' }])
    expect(items[0].x + ITEM.width / 2).toBeCloseTo(start.blocks[index].x + BLOCK.width / 2)
    expect(bag).toEqual(['multi'])
    expect(hitOnly(start, 0)).toMatchObject({ items: [], bag: start.bag })
  })

  it('アイテムの順番は、次の面へ引き継ぐ', () => {
    expect(press({ ...createGame(), phase: 'cleared', bag: ['life', 'wide'] }, 0).bag).toEqual(['life', 'wide'])
  })

  it('どの面にも、アイテムの出るブロックがある', () => {
    for (const { rows } of STAGES) expect(createBlocks(rows).filter((block) => block.hasItem).length).toBeGreaterThanOrEqual(3)
  })

  it('ボールが増えるアイテムは、2つ足す。上限より多くはならない', () => {
    const game = aboutToCatch('multi')
    const moving = { ...game, balls: [{ x: 200, y: 400, vx: 0, vy: -SPEED }], combo: 3 }
    const split = advance(moving, 0, 0.05)
    expect(split.balls).toHaveLength(3)
    expect(split.balls[0], '先頭の本体は、元のまま進む').toMatchObject({ x: 200, vy: -SPEED })
    expect(split.combo).toBe(3)
    const many = { ...moving, balls: Array.from({ length: MAX_BALLS - 1 }, () => moving.balls[0]) }
    expect(advance(many, 0, 0.05).balls).toHaveLength(MAX_BALLS)
  })

  it('爆発のアイテムを取ると、決まった回数だけ、当たったブロックの周りも壊れる。ボールは跳ね返る', () => {
    const start = { ...createGame(), blocks: createBlocks(['.......#', '###.....', '###.....', '###.....']) }
    const game = advance({ ...start, ...aboutToCatch('blast'), blocks: start.blocks }, 0, 0.05)
    expect(game.blasts).toBe(BLASTS)
    const hit = start.blocks[8]
    const ball = { x: hit.x + BLOCK.width / 2, y: hit.y + BLOCK.height + 15, vx: 0, vy: -SPEED }
    const after = advance({ ...game, balls: [ball] }, 0, 0.05)
    // いちばん下の段の真ん中に当たり、下の2段の6つが消える。離れたブロックと、いちばん上の段は残る
    expect(after.blocks).toEqual(start.blocks.slice(0, 4))
    expect(after).toMatchObject({ blasts: BLASTS - 1, balls: [{ vy: SPEED }], combo: 6 })
  })

  it('床のアイテムを取ると、落ちたボールが1回だけ戻ってくる', () => {
    const game = advance(aboutToCatch('floor'), 0, 0.05)
    expect(game.floor).toBe(true)
    const falling = { ...game, balls: [{ x: 20, y: 590, vx: 0, vy: SPEED }], combo: 3 }
    const saved = run(falling, 0.2)
    expect(saved).toMatchObject({ floor: false, lives: LIVES, balls: [{ vy: -SPEED }], combo: 3 })
    expect(run({ ...falling, floor: false }, 0.5)).toMatchObject({ phase: 'ready', lives: LIVES - 1 })
  })

  it('残りが増えるアイテムは、1つ増やす', () => {
    expect(advance(aboutToCatch('life'), 0, 0.05).lives).toBe(LIVES + 1)
  })

  it('取ると、中央の位置を変えずにバーが伸び、時間がたつと元に戻る', () => {
    const before = aboutToCatch()
    const wide = advance(before, 0, 0.05)
    expect(wide).toMatchObject({ items: [], wideSeconds: WIDE_SECONDS, paddle: { width: PADDLE.wideWidth } })
    expect(wide.paddle.x + wide.paddle.width / 2).toBe(before.paddle.x + before.paddle.width / 2)
    expect(run(wide, WIDE_SECONDS - 0.5).paddle.width).toBe(PADDLE.wideWidth)
    expect(run(wide, WIDE_SECONDS + 0.5).paddle).toEqual(before.paddle)
  })

  it('伸びている間にもう1つ取ると、残り時間が最初に戻り、長さはそれ以上伸びない', () => {
    const game = advance({ ...aboutToCatch(), wideSeconds: 1 }, 0, 0.05)
    expect(game).toMatchObject({ wideSeconds: WIDE_SECONDS, paddle: { width: PADDLE.wideWidth } })
  })

  it('ボールを落とすか、次の面へ進むと、バーは元の長さに戻り、アイテムは消える', () => {
    const wide = { ...advance(aboutToCatch(), 0, 0.05), items: [{ x: 0, y: 100, kind: 'wide' as const }], blasts: 2, floor: true }
    const reset = { phase: 'ready', items: [], wideSeconds: 0, blasts: 0, floor: false, paddle: { width: PADDLE.width } }
    expect(drop({ ...wide, floor: false })).toMatchObject(reset)
    expect(press({ ...wide, phase: 'cleared' }, 0)).toMatchObject(reset)
  })
})

describe('コンボ', () => {
  it('続けて壊すと、ボーナスが付く', () => {
    const game = hitOnly(createGame(), createGame().blocks.length - 1, 2)
    expect(game).toMatchObject({ combo: 3, score: 10 + 20 })
  })

  const returning = { x: FIELD.width / 2, y: PADDLE.y - 15, vx: 0, vy: SPEED }
  const still = { x: 20, y: 400, vx: 0, vy: 0 }
  const playing = (balls: Game['balls'], changes: Partial<Game> = {}): Game => ({
    ...createGame(),
    phase: 'playing',
    combo: 5,
    balls,
    ...changes,
  })

  it('本体がバーに戻ると最初から数え直し、分身が戻っても続く', () => {
    expect(advance(playing([returning, still]), 0, 0.05).combo).toBe(0)
    expect(advance(playing([still, returning]), 0, 0.05).combo).toBe(5)
  })

  it('分身が壊したブロックも、同じコンボに数える', () => {
    const [block] = createGame().blocks
    const ghost = { x: block.x + BLOCK.width / 2, y: block.y + BLOCK.height + 15, vx: 0, vy: -SPEED }
    expect(advance(playing([still, ghost], { blocks: [block, createGame().blocks[5]] }), 0, 0.05).combo).toBe(6)
  })

  it('本体が落ちると、分身が本体になってコンボが続く', () => {
    const lost = { x: 20, y: FIELD.height + 5, vx: 0, vy: SPEED }
    const game = advance(playing([lost, still, still]), 0, 0.05)
    expect(game).toMatchObject({ phase: 'playing', combo: 5, lives: LIVES })
    expect(game.balls).toHaveLength(2)
    expect(advance({ ...game, balls: [returning, still] }, 0, 0.05).combo).toBe(0)
  })
})

describe('敵', () => {
  const still = { x: 20, y: 450, vx: 0, vy: 0 }
  const playing = (changes: Partial<Game>): Game => ({ ...createGame(), phase: 'playing', balls: [still], ...changes })
  const enemy = { ...createEnemy(), x: 200 }

  it('待つ時間が過ぎると1体ずつ出て、決まった数で終わる', () => {
    let game = playing({ enemiesLeft: 2 })
    const wait = () => {
      for (let i = 0; i < ENEMY_WAIT * 20 + 2; i++) game = advance(game, 0, 0.05)
    }
    wait()
    expect(game.enemy).not.toBeNull()
    expect(game.enemiesLeft).toBe(1)
    wait()
    expect(game.enemiesLeft).toBe(1)
    game = { ...game, enemy: null }
    wait()
    expect(game).toMatchObject({ enemiesLeft: 0 })
    game = { ...game, enemy: null }
    wait()
    expect(game.enemy).toBeNull()
  })

  it('ボールを当てると倒せて、ボールは跳ね返る。得点とコンボは増えない', () => {
    const ball = { x: enemy.x + 24, y: enemy.y + ENEMY.height + 15, vx: 0, vy: -SPEED }
    const game = advance(playing({ enemy, balls: [ball], combo: 1 }), 0, 0.05)
    expect(game).toMatchObject({ enemy: null, score: 0, combo: 1 })
    expect(game.balls[0].vy).toBe(SPEED)
  })

  it('弾がバーに当たると縮み、時間がたつと戻る。残り数は減らない', () => {
    const start = createGame().paddle
    const shots = [{ x: start.x + 40, y: PADDLE.y - SHOT.height - 1 }]
    let game = advance(playing({ shots, wideSeconds: 5 }), 0, 0.05)
    const narrow = { narrowSeconds: NARROW_SECONDS, wideSeconds: 0, lives: LIVES, paddle: { width: PADDLE.narrowWidth } }
    expect(game).toMatchObject({ ...narrow, shots: [] })
    for (let i = 0; i < NARROW_SECONDS * 20 + 2; i++) game = advance(game, 0, 0.05)
    expect(game.paddle.width).toBe(PADDLE.width)
  })

  it('縮んでいる間にアイテムを取ると、すぐに伸びる', () => {
    const items = [{ x: createGame().paddle.x + 20, y: PADDLE.y - ITEM.height - 1, kind: 'wide' as const }]
    const game = advance(playing({ items, narrowSeconds: 5 }), 0, 0.05)
    expect(game).toMatchObject({ narrowSeconds: 0, paddle: { width: PADDLE.wideWidth } })
  })
})

// 動く壁や敵があっても、ボールが挟まったり、同じ所を回り続けたりしないことを確かめる
it.each([0.1, 0.25, 0.4, 0.6, -0.3, -0.5])('角度 %s で発射しても、全部の面を最後まで消せる', (angle) => {
  const random = seededRandom()
  let game = createGame()
  for (let stage = 0; stage < STAGES.length; stage++) {
    game = press(game, angle)
    const { speed } = STAGES[stage]
    for (let frame = 0; game.phase === 'playing' && frame < 60 * 600; frame++) {
      // 落ちてくるボールのうち、いちばん下のものを追う
      const target = game.balls.toSorted((a, b) => Number(b.vy > 0) - Number(a.vy > 0) || b.y - a.y)[0]
      const aim = target.x + Math.sin(frame / 50) * (game.paddle.width * 0.4)
      game = advance(placePaddle(game, centerPaddle(game.paddle, aim)), 0, 1 / 60, random)
      for (const ball of game.balls) {
        expect(Math.hypot(ball.vx, ball.vy)).toBeCloseTo(speed)
        expect(Math.abs(ball.vy)).toBeGreaterThan(1)
      }
    }
    expect(game.lives).toBeGreaterThanOrEqual(LIVES)
    expect(game.phase).toBe(stage === STAGES.length - 1 ? 'completed' : 'cleared')
    game = press(game, 0)
  }
})
