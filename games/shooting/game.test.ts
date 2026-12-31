import { describe, expect, it } from 'vitest'
import { autoplay } from './autopilot.ts'
import { DIFFICULTIES } from './difficulty.ts'
import type { Difficulty } from './difficulty.ts'
import { createEnemy } from './enemies.ts'
import { FIELD, STEP } from './field.ts'
import { BOMBS, BONUS_PER_LIFE, CLEARED_SECONDS, DYING_SECONDS, createGame, movePlayer, placePlayer, step, useBomb } from './game.ts'
import type { Game, GameEvent } from './game.ts'
import { MAX_POWER, PLAYER } from './player.ts'
import { STAGES } from './stages.ts'

function run(game: Game, seconds: number): GameEvent[] {
  return Array.from({ length: Math.round(seconds / STEP) }, () => step(game)).flat()
}

const bulletAt = ({ x, y }: { x: number; y: number }) => ({ x, y, vx: 0, vy: 0 })

/** ボスだけが残った状態にする。 */
function fightBoss(game: Game) {
  game.time = 1000
  run(game, 3)
  game.bullets = []
  return game.boss!
}

describe('自機', () => {
  it('画面の外へは出ない', () => {
    const game = createGame('normal')
    movePlayer(game, { x: -9999, y: 9999 })
    expect(game.player).toEqual({ x: PLAYER.margin, y: FIELD.height - PLAYER.margin })
  })

  it('弾が当たると残りと強さが減り、弾が消え、しばらく当たらない', () => {
    const game = createGame('normal')
    game.power = 3
    game.bombs = 0
    game.bullets = [bulletAt(game.player)]
    expect(step(game).map(({ type }) => type)).toEqual(['hurt'])
    expect(game).toMatchObject({ lives: 2, power: 2, bombs: 0, bullets: [] })

    game.bullets = [bulletAt(game.player)]
    expect(step(game)).toEqual([])
    expect(game.lives).toBe(2)
  })

  it('ボムがあれば、当たる代わりに自動で使い、残りも強さも減らない', () => {
    const game = createGame('normal')
    game.power = 3
    game.bullets = [bulletAt(game.player), bulletAt({ x: 10, y: 10 })]
    expect(step(game).map(({ type }) => type)).toEqual(['bombed'])
    expect(game).toMatchObject({ lives: 3, power: 3, bombs: BOMBS - 1, bullets: [] })
    expect(game.safe).toBeGreaterThan(1)
  })

  it('弾が機体の端をかすめただけでは当たらない', () => {
    const game = createGame('normal')
    game.bullets = [bulletAt({ x: game.player.x + 12, y: game.player.y })]
    step(game)
    expect(game.lives).toBe(3)
  })

  it('残りがなくなるとゲームオーバーになり、もう進まない', () => {
    const game = createGame('normal')
    game.lives = 1
    game.bombs = 0
    game.bullets = [bulletAt(game.player)]
    expect(step(game).map(({ type }) => type)).toEqual(['hurt', 'over'])
    const { x } = game.player
    placePlayer(game, { x: 100, y: 100 })
    expect(step(game)).toEqual([])
    expect(game).toMatchObject({ phase: 'over', lives: 0, player: { x } })
  })
})

describe('敵とアイテム', () => {
  it('撃つと倒せて、得点が入る', () => {
    const game = createGame('normal')
    game.enemies = [createEnemy('gunner', game.player.x, 1, 130)]
    expect(run(game, 3).filter(({ type }) => type === 'kill')).toHaveLength(1)
    expect(game.score).toBe(400)
  })

  it('10機倒すごとにアイテムが落ち、50機目はボムになる', () => {
    const game = createGame('normal')
    const drop = (kills: number) => {
      game.kills = kills
      game.items = []
      const enemy = createEnemy('scout', 60, 1, 130)
      enemy.hp = 0
      game.enemies = [enemy]
      step(game)
      return game.items.map(({ kind }) => kind)
    }
    expect([drop(8), drop(9), drop(39), drop(49)]).toEqual([[], ['power'], ['power'], ['bomb']])
  })

  it('強化アイテムを取ると弾が強くなり、最大なら得点になる', () => {
    const game = createGame('normal')
    for (let power = 2; power <= MAX_POWER; power++) {
      game.items = [{ kind: 'power', ...game.player }]
      step(game)
      expect(game.power).toBe(power)
    }
    game.items = [{ kind: 'power', ...game.player }]
    step(game)
    expect(game).toMatchObject({ power: MAX_POWER, score: 500, items: [] })
  })

  it('ボムは弾を消して敵を傷つけ、使い切ると使えない', () => {
    const game = createGame('normal')
    game.enemies = [createEnemy('scout', 100, 1, 130), createEnemy('heavy', 300, 1, 130)]
    game.bullets = [bulletAt({ x: 10, y: 10 })]
    expect(useBomb(game).map(({ type }) => type)).toEqual(['bombed', 'kill'])
    expect(game).toMatchObject({ bullets: [], bombs: BOMBS - 1, enemies: [{ kind: 'heavy', hp: 15 }] })
    game.bombs = 0
    expect(useBomb(game)).toEqual([])
  })
})

describe('ボスと面', () => {
  it('体力が減ると撃ち方が変わり、倒すと次の面へ進む', () => {
    const game = createGame('normal')
    const boss = fightBoss(game)
    expect(boss.patterns).toBe(STAGES[0].boss.phases[0])
    boss.hp = boss.maxHp / 2
    expect(step(game).map(({ type }) => type)).toContain('change')
    expect(boss.patterns).toBe(STAGES[0].boss.phases[1])

    boss.hp = 0
    expect(step(game).map(({ type }) => type)).toEqual(['beaten'])
    expect(run(game, DYING_SECONDS + STEP).slice(-2).map(({ type }) => type)).toEqual(['kill', 'cleared'])
    run(game, CLEARED_SECONDS + 0.1)
    expect(game).toMatchObject({ phase: 'playing', stage: 1, boss: null })
  })

  it('倒したボスは、弾を撃たず、当たらず、爆発しながらしばらく残る', () => {
    const game = createGame('normal')
    const boss = fightBoss(game)
    boss.hp = 0
    step(game)
    placePlayer(game, boss)
    const events = run(game, DYING_SECONDS - 0.2)
    expect(new Set(events.map(({ type }) => type))).toEqual(new Set(['blast']))
    expect(events.length).toBeGreaterThan(8)
    expect(game).toMatchObject({ phase: 'dying', lives: 3, bullets: [], boss })
  })

  it('現れる途中のボスには、弾もボムも効かない', () => {
    const game = createGame('normal')
    game.time = 1000
    step(game)
    useBomb(game)
    expect(game.boss!.hp).toBe(game.boss!.maxHp)
  })

  it('最後の面を終えると、残りの数だけボーナスが入る', () => {
    const game = createGame('normal', STAGES.length - 1)
    fightBoss(game).hp = 0
    const before = game.score
    run(game, DYING_SECONDS + 0.1)
    expect(game.phase).toBe('completed')
    expect(game.score).toBe(before + 5000 + 3 * BONUS_PER_LIFE)
  })
})

describe('自動操縦で最後まで遊ぶ', () => {
  const levels = Object.keys(DIFFICULTIES) as Difficulty[]

  it.each(levels)('%s は、ボムを使わなくても、よけるだけで全面クリアできる', (difficulty) => {
    const { game, seconds } = autoplay(difficulty, 6)
    expect(game.phase).toBe('completed')
    // 長すぎず短すぎない
    expect(seconds).toBeGreaterThan(180)
    expect(seconds).toBeLessThan(420)
  })

  it('反応の遅い自動操縦では、難しいほど多く当たる', () => {
    // 1回だけでは偶然の差が大きいので、反応の速さを変えた2回の合計で比べる
    const [easy, normal, hard] = levels.map((difficulty) =>
      [42, 50].reduce((sum, thinkSteps) => sum + autoplay(difficulty, thinkSteps, true).hurt, 0),
    )
    expect(easy).toBeLessThan(normal)
    expect(normal).toBeLessThan(hard)
  }, 20_000)

  it('何もしないと、どの難しさでもゲームオーバーになる', () => {
    for (const difficulty of levels) {
      const game = createGame(difficulty)
      run(game, 300)
      expect(game.phase).toBe('over')
    }
  })
})
