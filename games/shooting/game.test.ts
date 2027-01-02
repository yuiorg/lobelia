import { describe, expect, it } from 'vitest'
import { autoplay } from './autopilot.ts'
import { BEAM_LIT_SECONDS, BEAM_WARN_SECONDS } from './beam.ts'
import { BOMB_DAMAGE, BOMB_SECONDS, MAX_BOMB_LEVEL, reachOf } from './bomb.ts'
import { createEnemy } from './enemies.ts'
import { FIELD, STEP, isNear } from './field.ts'
import { BONUS_PER_LIFE, CLEARED_SECONDS, DYING_SECONDS, LIVES, createGame, movePlayer, placePlayer, step } from './game.ts'
import type { Game, GameEvent } from './game.ts'
import { HELPER_SPEED, moveHelper } from './helper.ts'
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
    game.bullets = [bulletAt(game.player)]
    expect(step(game).map(({ type }) => type)).toEqual(['hurt'])
    expect(game).toMatchObject({ lives: LIVES - 1, power: 2, bullets: [] })

    game.bullets = [bulletAt(game.player)]
    expect(step(game)).toEqual([])
    expect(game.lives).toBe(LIVES - 1)
  })

  it('弾が機体の端をかすめただけでは当たらない', () => {
    const game = createGame()
    game.bullets = [bulletAt({ x: game.player.x + 12, y: game.player.y })]
    step(game)
    expect(game.lives).toBe(LIVES)
  })

  it('残りがなくなるとゲームオーバーになり、もう進まない', () => {
    const game = createGame()
    game.lives = 1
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

  it('10機倒すごとに、決まった順でアイテムが落ち、効き目のないものは飛ばす', () => {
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
    expect(drop(8)).toEqual([])
    expect([9, 19, 29, 39, 49].flatMap(drop)).toEqual(['power', 'shield', 'power', 'helper', 'bomb'])
    game.power = MAX_POWER
    game.shield = true
    expect([59, 69, 79].flatMap(drop)).toEqual(['helper', 'bomb', 'helper'])
    Object.assign(game, { helpers: [1, -1].map((side) => ({ ...game.player, side, turn: 0, vx: 0, vy: 0 })), bombLevel: MAX_BOMB_LEVEL })
    expect(drop(89)).toHaveLength(1)
  })

  it('バリアは1回だけ代わりに壊れ、周りの弾を消す。光線からも守る', () => {
    const game = createGame()
    game.items = [{ kind: 'shield', ...game.player }]
    step(game)
    expect(game.shield).toBe(true)
    game.power = 3
    const far = bulletAt({ x: 20, y: 20 })
    game.bullets = [bulletAt(game.player), bulletAt({ x: game.player.x + 40, y: game.player.y }), far]
    expect(step(game).map(({ type }) => type)).toEqual(['guarded'])
    expect(game).toMatchObject({ shield: false, lives: LIVES, power: 3, bullets: [far] })
    expect(game.safe).toBeGreaterThan(1)

    Object.assign(game, { shield: true, safe: 0, bullets: [], beams: [{ x: game.player.x, age: BEAM_WARN_SECONDS }] })
    expect(step(game).map(({ type }) => type)).toContain('guarded')
  })

  it('子機は2機まで付き、自機に付いてこずに、ゆっくり画面を動き回りながら撃つ', () => {
    const game = createGame()
    for (const count of [1, 2, 2]) {
      game.items = [{ kind: 'helper', ...game.player }]
      step(game)
      expect(game.helpers).toHaveLength(count)
    }
    const { player } = game
    let [near, mirrored] = [0, 0]
    for (let i = 0; i < 3600; i++) {
      const before = game.helpers.map(({ x, y }) => ({ x, y }))
      for (const helper of game.helpers) moveHelper(helper, player)
      game.helpers.forEach(({ x, y }, n) => {
        expect(Math.hypot(x - before[n].x, y - before[n].y)).toBeLessThanOrEqual(HELPER_SPEED * STEP * 1.01)
        expect(x > 20 && x < FIELD.width - 20 && y > 300 && y < FIELD.height - 20).toBe(true)
        if (isNear({ x, y }, player, 50)) near++
      })
      const [a, b] = game.helpers
      if (isNear(a, { x: FIELD.width - b.x, y: b.y }, 15)) mirrored++
    }
    // 同時に飛び出した直後のほかは、左右対称に動き続けない
    expect(mirrored / 3600).toBeLessThan(0.2)
    // 自機のそばにいるのは、飛び出した直後くらい
    expect(near / 7200).toBeLessThan(0.05)

    // 途中で自機が動いても、動きは変わらない
    const [helper] = game.helpers
    const other = { ...helper }
    moveHelper(helper, player)
    moveHelper(other, { x: 30, y: 700 })
    expect(other).toEqual(helper)

    game.shots = []
    game.reload = 0
    step(game)
    expect(game.shots).toHaveLength(3)
  })

  it('弾・敵・光線に当たった子機だけが壊れ、残りは減らない', () => {
    const helpersOf = () => {
      const game = createGame()
      game.player = { x: 200, y: 296 }
      game.helpers = [{ x: 240, y: 300, side: 1, turn: 0, vx: 0, vy: 0 }, { x: 160, y: 300, side: -1, turn: 0, vx: 0, vy: 0 }]
      return game
    }
    const shot = helpersOf()
    shot.bullets = [bulletAt({ x: 243, y: 303 })]
    expect(step(shot).map(({ type }) => type)).toEqual(['lost'])
    expect(shot).toMatchObject({ lives: LIVES, bullets: [] })
    expect(shot.helpers.map(({ side }) => side)).toEqual([-1])

    const crashed = helpersOf()
    crashed.enemies = [createEnemy('rock', 256, 1, 0)]
    Object.assign(crashed.enemies[0], { y: 300, hp: 99 })
    step(crashed)
    expect(crashed.helpers).toHaveLength(1)

    const lit = helpersOf()
    lit.beams = [{ x: 250, age: BEAM_WARN_SECONDS }]
    step(lit)
    expect(lit).toMatchObject({ lives: LIVES, helpers: [{ side: -1 }] })

    const safe = helpersOf()
    Object.assign(safe, { safe: 1, bullets: [bulletAt({ x: 243, y: 303 })] })
    step(safe)
    expect(safe.helpers).toHaveLength(2)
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

  it('ボムのアイテムで爆発が広がり、最大なら得点になる。機体のアイテムで残りが増える', () => {
    const game = createGame()
    for (let level = 2; level <= MAX_BOMB_LEVEL; level++) {
      game.items = [{ kind: 'bomb', ...game.player }]
      step(game)
      expect(game.bombLevel).toBe(level)
      expect(reachOf(level)).toBeGreaterThan(reachOf(level - 1))
    }
    game.items = [{ kind: 'bomb', ...game.player }, { kind: 'life', ...game.player }]
    step(game)
    expect(game).toMatchObject({ bombLevel: MAX_BOMB_LEVEL, score: 500, lives: LIVES + 1 })
  })
})

describe('ボム', () => {
  it('一定の間隔で自動で撃ち出し、しばらく飛ぶと爆発する', () => {
    const game = createGame()
    const bursts = []
    for (let steps = 1; steps * STEP < BOMB_SECONDS * 3 + 2; steps++) {
      game.enemies = []
      game.bullets = []
      for (const event of step(game)) if (event.type === 'bombed') bursts.push(steps * STEP)
    }
    expect(bursts).toHaveLength(3)
    expect(bursts[1] - bursts[0]).toBeCloseTo(BOMB_SECONDS, 1)
    expect(bursts[2] - bursts[1]).toBeCloseTo(BOMB_SECONDS, 1)
  })

  it('敵に触れると爆発し、範囲の中の敵を傷つけて弾を消す。範囲の外には届かない', () => {
    const game = createGame()
    const at = { x: 60, y: 300 }
    const near = { ...createEnemy('heavy', at.x, 1, 0), y: at.y, age: 0 }
    near.age = (at.y + 30) / 48
    game.enemies = [near]
    game.bullets = [bulletAt({ x: at.x + 60, y: at.y }), bulletAt({ x: at.x + 300, y: at.y })]
    game.bombs = [{ ...at, age: 0 }]
    const events = step(game)
    expect(events).toEqual([expect.objectContaining({ type: 'bombed', reach: reachOf(1), bullets: [expect.objectContaining({ x: at.x + 60 })] })])
    expect(near.hp).toBe(near.maxHp - BOMB_DAMAGE)
    expect(game.bullets).toHaveLength(1)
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

  it('光り終わると消える', () => {
    const game = createGame()
    game.beams = [{ x: 20, age: 0 }]
    run(game, BEAM_WARN_SECONDS + BEAM_LIT_SECONDS + 0.1)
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
    expect(game.items.map(({ kind }) => kind), '残りが1つ増えるアイテムを落とす').toContain('life')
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
    expect(game).toMatchObject({ phase: 'dying', lives: LIVES, bullets: [], boss })
  })

  it('現れる途中のボスには、弾もボムも効かない', () => {
    const game = createGame()
    game.time = 1000
    step(game)
    game.bombs = [{ x: game.boss!.x, y: game.boss!.y, age: 0 }]
    expect(step(game).map(({ type }) => type)).toContain('bombed')
    expect(game.boss!.hp).toBe(game.boss!.maxHp)
  })

  it('最後の面を終えると、残りの数だけボーナスが入る', () => {
    const game = createGame(STAGES.length - 1)
    fightBoss(game).hp = 0
    const before = game.score
    run(game, DYING_SECONDS + 0.1)
    expect(game.phase).toBe('completed')
    expect(game.score).toBe(before + 5000 + LIVES * BONUS_PER_LIFE)
  })
})

describe('自動操縦で最後まで遊ぶ', () => {
  it('よけるだけで全面クリアできる', () => {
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
