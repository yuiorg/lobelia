import { describe, expect, it } from 'vitest'
import { autoplay } from './autopilot.ts'
import { BEAM_LIT_SECONDS, BEAM_WARN_SECONDS } from './beam.ts'
import { createEnemy } from './enemies.ts'
import { FIELD, STEP } from './field.ts'
import { BOMBS, BONUS_PER_LIFE, CLEARED_SECONDS, DYING_SECONDS, LIVES, createGame, movePlayer, placePlayer, step, useBomb } from './game.ts'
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
    const game = createGame()
    movePlayer(game, { x: -9999, y: 9999 })
    expect(game.player).toEqual({ x: PLAYER.margin, y: FIELD.height - PLAYER.margin })
  })

  it('弾が当たると残りと強さが減り、弾が消え、しばらく当たらない', () => {
    const game = createGame()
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
    const game = createGame()
    game.power = 3
    game.bullets = [bulletAt(game.player), bulletAt({ x: 10, y: 10 })]
    expect(step(game).map(({ type }) => type)).toEqual(['bombed'])
    expect(game).toMatchObject({ lives: LIVES, power: 3, bombs: BOMBS - 1, bullets: [] })
    expect(game.safe).toBeGreaterThan(1)
  })

  it('弾が機体の端をかすめただけでは当たらない', () => {
    const game = createGame()
    game.bullets = [bulletAt({ x: game.player.x + 12, y: game.player.y })]
    step(game)
    expect(game.lives).toBe(3)
  })

  it('残りがなくなるとゲームオーバーになり、もう進まない', () => {
    const game = createGame()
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
    const game = createGame()
    game.enemies = [createEnemy('gunner', game.player.x, 1, 130)]
    expect(run(game, 3).filter(({ type }) => type === 'kill')).toHaveLength(1)
    expect(game.score).toBe(400)
  })

  it('10機倒すごとにアイテムが落ち、50機目はボムになる', () => {
    const game = createGame()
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
    const game = createGame()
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
    const game = createGame()
    game.enemies = [createEnemy('scout', 100, 1, 130), createEnemy('heavy', 300, 1, 130)]
    game.bullets = [bulletAt({ x: 10, y: 10 })]
    expect(useBomb(game).map(({ type }) => type)).toEqual(['bombed', 'kill'])
    expect(game).toMatchObject({ bullets: [], bombs: BOMBS - 1, enemies: [{ kind: 'heavy', hp: 15 }] })
    game.bombs = 0
    expect(useBomb(game)).toEqual([])
  })
})

describe('岩', () => {
  it('壊すと、左右へ飛ぶ2つのかけらに割れる', () => {
    const game = createGame(1)
    const rock = { ...createEnemy('rock', 240, 1, 0), y: 200, hp: 0 }
    game.enemies = [rock]
    step(game)
    expect(game.enemies.map(({ kind }) => kind)).toEqual(['pebble', 'pebble'])
    expect(Math.sign(game.enemies[0].vx)).toBe(-Math.sign(game.enemies[1].vx))
  })

  it('ボスを倒すと、ボスが落とした岩も消える', () => {
    const game = createGame(1)
    const boss = fightBoss(game)
    run(game, 2)
    expect(game.enemies.some(({ kind }) => kind === 'rock')).toBe(true)
    boss.hp = 0
    step(game)
    expect(game.enemies).toEqual([boss])
  })
})

describe('光線', () => {
  /** 自機から dx だけ離れた光線が、何秒後に当たったか。当たらなければ null。 */
  const hitAt = (dx: number) => {
    const game = createGame()
    game.bombs = 0
    game.beams = [{ x: game.player.x + dx, age: 0 }]
    for (let steps = 1; game.beams.length > 0; steps++) {
      if (step(game).some(({ type }) => type === 'hurt')) return steps * STEP
    }
    return null
  }

  it('予告の間は当たらず、光ると当たる。横にずれていれば当たらない', () => {
    expect(hitAt(0)).toBeCloseTo(BEAM_WARN_SECONDS, 1)
    expect(hitAt(25)).toBeNull()
  })

  it('光り終わると消え、ボムでも消せる', () => {
    const game = createGame()
    game.beams = [{ x: 20, age: 0 }]
    run(game, BEAM_WARN_SECONDS + BEAM_LIT_SECONDS + 0.1)
    expect(game.beams).toEqual([])
    game.beams = [{ x: 20, age: 0 }]
    useBomb(game)
    expect(game.beams).toEqual([])
  })

  it('面の光線が一度に光っても、よける場所が残る', () => {
    for (const { beams = [] } of STAGES) {
      const all = beams.flatMap(({ at, xs, gap }) => xs.map((x, i) => ({ x, at: at + gap * i })))
      for (const { at } of all) {
        const lit = all.filter((other) => Math.abs(other.at - at) < BEAM_LIT_SECONDS).map(({ x }) => x)
        const edges = [0, ...lit.sort((a, b) => a - b), FIELD.width]
        expect(Math.max(...edges.slice(1).map((x, i) => x - edges[i]))).toBeGreaterThan(110)
      }
    }
  })
})

describe('ボスと面', () => {
  it('体力が減ると撃ち方が変わり、倒すと次の面へ進む', () => {
    const game = createGame()
    const boss = fightBoss(game)
    expect(boss.patterns).toBe(STAGES[0].boss.phases[0])
    boss.hp = boss.maxHp / 2
    expect(step(game).map(({ type }) => type)).toContain('change')
    expect(boss.patterns).toBe(STAGES[0].boss.phases[1])

    boss.hp = 0
    expect(step(game).map(({ type }) => type)).toEqual(['beaten'])
    expect(run(game, DYING_SECONDS + STEP).slice(-2).map(({ type }) => type)).toEqual(['kill', 'cleared'])
    expect(game.items.map(({ kind }) => kind), '次の面のために、ボムを1つ落とす').toContain('bomb')
    run(game, CLEARED_SECONDS + 0.1)
    expect(game).toMatchObject({ phase: 'playing', stage: 1, boss: null })
  })

  it('倒したボスは、弾を撃たず、当たらず、爆発しながらしばらく残る', () => {
    const game = createGame()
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
    const game = createGame()
    game.time = 1000
    step(game)
    useBomb(game)
    expect(game.boss!.hp).toBe(game.boss!.maxHp)
  })

  it('最後の面を終えると、残りの数だけボーナスが入る', () => {
    const game = createGame(STAGES.length - 1)
    fightBoss(game).hp = 0
    const before = game.score
    run(game, DYING_SECONDS + 0.1)
    expect(game.phase).toBe('completed')
    expect(game.score).toBe(before + 5000 + 3 * BONUS_PER_LIFE)
  })
})

describe('自動操縦で最後まで遊ぶ', () => {
  it('ボムを使わなくても、よけるだけで全面クリアできる', () => {
    const { game, seconds } = autoplay(6)
    expect(game.phase).toBe('completed')
    // 長すぎず短すぎない
    expect(seconds).toBeGreaterThan(300)
    expect(seconds).toBeLessThan(600)
  })

  it('反応が遅いほど多く当たる', () => {
    expect(autoplay(6, true).hurt).toBeLessThan(autoplay(42, true).hurt)
  }, 20_000)

  it('何もしないと、ゲームオーバーになる', () => {
    const game = createGame()
    run(game, 300)
    expect(game.phase).toBe('over')
  })
})
