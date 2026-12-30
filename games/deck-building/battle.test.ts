import { describe, expect, it } from 'vitest'
import { DRAW, ENERGY, HAND_LIMIT, createBattle, damageOf, nextMove, passTurn, useCard } from './battle.ts'
import type { Battle } from './battle.ts'
import type { Card, CardId } from './cards.ts'
import type { EnemyId } from './enemies.ts'
import { seededRandom } from '../../src/random.ts'

const cards = (...ids: CardId[]): Card[] => ids.map((id) => ({ id, up: false }))

/** 手札を決めて戦いを始める。敵の体力は減らしすぎないように多くする。 */
function battleWith(hand: CardId[], enemyId: EnemyId = 'slime', rest: CardId[] = []): Battle {
  const battle = createBattle(enemyId, 'normal', 60, 60, [], seededRandom())
  battle.enemy.hp = battle.enemy.maxHp = 200
  battle.hand = cards(...hand)
  battle.draw = cards(...rest)
  return battle
}
const use = (battle: Battle, index = 0) => useCard(battle, index, seededRandom())
const pass = (battle: Battle) => passTurn(battle, seededRandom())

describe('自分の番', () => {
  it('攻撃は敵の体力を減らし、エネルギーを使って捨て札に行く', () => {
    const battle = battleWith(['slash'])
    use(battle)
    expect(battle.enemy.hp).toBe(194)
    expect(battle.energy).toBe(ENERGY - 1)
    expect(battle.hand).toEqual([])
    expect(battle.discard).toEqual(cards('slash'))
  })

  it('敵の守りが先に減り、残りだけ体力が減る', () => {
    const battle = battleWith(['slash'])
    battle.enemy.block = 4
    expect(use(battle)).toEqual([{ type: 'hit', who: 'enemy', amount: 2, hp: 198, block: 0 }])
  })

  it('力は1回ごとに増え、脱力で25%減り、すきで50%増える', () => {
    const battle = battleWith(['double'])
    battle.player.power = 3
    use(battle)
    expect(battle.enemy.hp).toBe(200 - 8 * 2)
    battle.player.weak = 1
    expect(damageOf(5, battle.player, battle.enemy)).toBe(6)
    battle.enemy.expose = 1
    expect(damageOf(5, battle.player, battle.enemy)).toBe(9)
  })

  it('使い切りのカードは、戦いの間なくなる', () => {
    const battle = battleWith(['strength'])
    use(battle)
    expect(battle.player.power).toBe(3)
    expect([...battle.hand, ...battle.draw, ...battle.discard]).toEqual([])
  })

  it('すきがあるときだけ、追い打ちでエネルギーが戻る', () => {
    const battle = battleWith(['chase', 'chase'])
    use(battle)
    expect(battle.energy).toBe(ENERGY - 1)
    battle.enemy.expose = 1
    use(battle)
    expect(battle.energy).toBe(ENERGY - 1)
  })

  it('体当たりは、付いたあとの守りと同じダメージになる', () => {
    const battle = battleWith(['guard', 'ram'])
    use(battle)
    use(battle)
    expect(battle.player.block).toBe(9)
    expect(battle.enemy.hp).toBe(191)
  })

  it('毒を倍にする。毒がなければ何も起きない', () => {
    const battle = battleWith(['brew', 'poison', 'brew'])
    use(battle)
    expect(battle.enemy.poison).toBe(0)
    use(battle)
    use(battle)
    expect(battle.enemy.poison).toBe(10)
  })

  it('山札がなくなると捨て札を混ぜて引き、手札は上限を超えない', () => {
    const battle = battleWith(['plan', 'slash', 'slash', 'slash', 'slash', 'slash'])
    battle.discard = cards('guard', 'guard', 'guard')
    use(battle)
    expect(battle.hand).toHaveLength(HAND_LIMIT)
    expect(battle.draw).toHaveLength(2)
    expect(battle.discard).toEqual([])
  })
})

describe('番を終える', () => {
  it('敵が見せていた行動をして、手札とエネルギーが戻り、守りは消える', () => {
    const battle = battleWith(['guard', 'slash'], 'slime', ['slash', 'slash', 'slash', 'slash', 'slash'])
    const { attack } = nextMove(battle)
    use(battle)
    pass(battle)
    expect(battle.player.hp).toBe(60 - (attack! - 5))
    expect(battle.player.block).toBe(0)
    expect(battle.energy).toBe(ENERGY)
    expect(battle.hand).toHaveLength(DRAW)
    expect(battle.step).toBe(1)
  })

  it('毒は番のはじめにダメージになり、1減る。倒したら敵は行動しない', () => {
    const battle = battleWith([])
    battle.enemy.poison = 3
    pass(battle)
    expect(battle.enemy).toMatchObject({ hp: 197, poison: 2 })
    battle.enemy.hp = 2
    const { hp } = battle.player
    pass(battle)
    expect(battle.enemy.hp).toBe(0)
    expect(battle.player.hp).toBe(hp)
  })

  it('脱力は、付けた相手の攻撃を、書いてある数の番だけ弱める', () => {
    const battle = battleWith(['glare'])
    const attack = nextMove(battle).attack!
    use(battle)
    pass(battle)
    expect(battle.player.hp).toBe(60 - (Math.floor(attack * 0.75) - 3))
    expect(battle.enemy.weak).toBe(0)
  })

  it('敵に付けられたすきは、次の敵の攻撃まで残る', () => {
    const battle = battleWith([], 'spider')
    battle.step = 2
    pass(battle)
    expect(battle.player.expose).toBe(2)
    const attack = nextMove(battle).attack!
    pass(battle)
    expect(battle.player.hp).toBe(60 - Math.floor(attack * 1.5) - 3)
    expect(battle.player.expose).toBe(1)
  })

  it('とげは、攻撃されるたびに返す', () => {
    const battle = battleWith([], 'bee')
    battle.player.thorns = 4
    pass(battle)
    expect(battle.enemy.hp).toBe(200 - 4 * 2)
  })

  it('体力がなくなったら、そこで止まる', () => {
    const battle = battleWith([], 'bee')
    battle.player.hp = 1
    const events = pass(battle)
    expect(events).toHaveLength(1)
    expect(battle.hand).toEqual([])
  })

  it('続く効果が、毎ターンのはじめに起きる', () => {
    const battle = battleWith([], 'mushroom', Array(8).fill('slash'))
    Object.assign(battle, { blockEachTurn: 3, poisonEachTurn: 2, drawEachTurn: 1 })
    pass(battle)
    expect(battle.player.block).toBe(3)
    expect(battle.enemy.poison).toBe(2)
    expect(battle.hand).toHaveLength(6)
  })
})
