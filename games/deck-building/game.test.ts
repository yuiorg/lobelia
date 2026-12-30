import { describe, expect, it } from 'vitest'
import { finishGame } from './autopilot.ts'
import type { Style } from './autopilot.ts'
import { CARDS, REWARDS, describe as textOf, starterDeck } from './cards.ts'
import { FIGHTS, isEnemyId } from './enemies.ts'
import type { Level } from './enemies.ts'
import { MAX_HP, REST_HEAL, WIN_HEAL, choose, discard, endTurn, play, rest, startGame, upgrade } from './game.ts'
import type { Game } from './game.ts'
import { describeRecord, formatGame, formatRecord, parseGame, parseRecord } from './saved.ts'

/** 敵の体力を1にして、斬る1枚で勝つ。 */
function win(game: Game, hp = game.hp): Game {
  const battle = { ...game.battle, enemy: { ...game.battle.enemy, hp: 1, block: 0 }, player: { ...game.battle.player, hp } }
  return play({ ...game, battle: { ...battle, energy: 3, hand: [{ id: 'slash', up: false }] } }, 0)!.game
}
const start = () => startGame('normal', 5)

describe('冒険の進み方', () => {
  it('勝つと体力が少し戻り、違うカードが3枚出て、選ぶとデッキに入る', () => {
    const game = win(start(), 30)
    expect(game).toMatchObject({ phase: 'reward', hp: 30 + WIN_HEAL })
    expect(new Set(game.offers.map(({ id }) => id)).size).toBe(3)
    const next = choose(game, 1)!
    expect(next.deck).toEqual([...starterDeck(), game.offers[1]])
    expect(next).toMatchObject({ phase: 'battle', fight: 1 })
    expect(next.battle.enemyId).not.toBe(game.battle.enemyId)
    expect(choose(game, null)!.deck).toHaveLength(10)
    expect(choose(game, 3)).toBeNull()
  })

  it('休憩では、回復、強化、捨てるのどれか1つをして次へ進む', () => {
    const camp = choose(win(choose(win(start()), null)!, 20), null)!
    expect(camp).toMatchObject({ phase: 'camp', fight: 1 })
    expect(rest(camp)).toMatchObject({ phase: 'battle', fight: 2, hp: 20 + WIN_HEAL + REST_HEAL })
    expect(rest({ ...camp, hp: 59 })!.hp).toBe(MAX_HP)
    const stronger = upgrade(camp, 0)!
    expect(stronger.deck[0]).toEqual({ id: 'slash', up: true })
    expect(upgrade({ ...camp, deck: stronger.deck }, 0)).toBeNull()
    expect(discard(camp, 0)!.deck).toHaveLength(9)
  })

  it('ボスに勝つと、強化されたカードが出る。最後のボスに勝つとクリアになる', () => {
    expect(win({ ...start(), fight: 2 }).offers.every(({ up }) => up)).toBe(true)
    expect(win({ ...start(), fight: FIGHTS - 1 }).phase).toBe('won')
  })

  it('戦いのとき以外は、カードを使えない。エネルギーが足りないカードも使えない', () => {
    const game = win(start())
    expect(play(game, 0)).toBeNull()
    expect(endTurn(game)).toBeNull()
    const poor = start()
    expect(play({ ...poor, battle: { ...poor.battle, energy: 0 } }, 0)).toBeNull()
  })

  it('元の状態を変えず、同じ操作なら同じ結果になる', () => {
    const game = start()
    const before = formatGame(game)
    const next = endTurn(game)!.game
    expect(formatGame(game)).toBe(before)
    expect(endTurn(parseGame(before)!)!.game).toEqual(next)
  })
})

describe('カード', () => {
  it.each(Object.entries(CARDS))('%s は、強化すると変わり、文が4行に収まる', (id, { base, up }) => {
    expect(up).not.toEqual(base)
    for (const upgraded of [false, true]) {
      const lines = textOf({ id: id as keyof typeof CARDS, up: upgraded })
      expect(lines.length).toBeGreaterThan(0)
      expect(lines.length).toBeLessThanOrEqual(4)
    }
  })
})

describe('保存', () => {
  it('途中の冒険はそのまま戻り、終わった冒険や壊れたものは null になる', () => {
    const game = start()
    expect(parseGame(formatGame(game))).toEqual(game)
    const broken = (change: object) => parseGame(JSON.stringify({ ...game, ...change }))
    expect(parseGame(null)).toBeNull()
    expect(parseGame('{')).toBeNull()
    expect(parseGame('null')).toBeNull()
    expect(broken({ phase: 'won' })).toBeNull()
    expect(broken({ fight: FIGHTS })).toBeNull()
    expect(broken({ seed: 0 })).toBeNull()
    expect(broken({ deck: [{ id: 'toString', up: false }] })).toBeNull()
    expect(broken({ battle: { ...game.battle, enemyId: 'nobody' } })).toBeNull()
    expect(broken({ battle: { ...game.battle, player: { ...game.battle.player, poison: -1 } } })).toBeNull()
    expect(isEnemyId('constructor')).toBe(false)
  })

  it('記録', () => {
    expect(parseRecord(formatRecord({ clears: 2, best: 9 }))).toEqual({ clears: 2, best: 9 })
    expect(parseRecord('x')).toEqual({ clears: 0, best: 0 })
    expect([describeRecord({ clears: 0, best: 0 }), describeRecord({ clears: 0, best: 4 }), describeRecord({ clears: 1, best: 9 })]).toEqual(['', '最高4勝', 'クリア1回'])
  })
})

describe('難しさ（自動で遊ばせて確かめる）', () => {
  const RUNS = 80
  const rate = (level: Level, style: Style = 'careful') =>
    Array.from({ length: RUNS }, (_, i) => finishGame(level, i * 7717 + 1, style)).filter(({ phase }) => phase === 'won').length / RUNS

  it('考えて使えば、やさしいはほぼ勝て、難しいほど勝ちにくい。どれも勝つことはできる', { timeout: 60_000 }, () => {
    const [easy, normal, hard] = [rate('easy'), rate('normal'), rate('hard')]
    expect(easy).toBeGreaterThan(0.9)
    expect(normal).toBeGreaterThan(0.5)
    expect(normal).toBeLessThan(0.85)
    expect(hard).toBeGreaterThan(0.2)
    expect(hard).toBeLessThan(normal - 0.1)
  })

  it('でたらめに使うと、ふつうではほとんど勝てない', () => {
    expect(rate('normal', 'careless')).toBeLessThan(0.1)
  })

  it('選べるカードが十分にある', () => expect(REWARDS.length).toBeGreaterThanOrEqual(20))
})
