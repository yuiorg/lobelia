import { specOf, definitionOf } from './cards.ts'
import type { Card } from './cards.ts'
import { LEVEL_RATES, enemyOf } from './enemies.ts'
import type { EnemyId, Level, Move } from './enemies.ts'

export type Side = 'player' | 'enemy'

export type Fighter = {
  hp: number
  maxHp: number
  /** 受けるダメージを減らす。次の自分の番のはじめに消える。 */
  block: number
  /** 1回の攻撃ごとに増えるダメージ。 */
  power: number
  /** 与えるダメージが25%減る、残りの番。 */
  weak: number
  /** 受けるダメージが50%増える、残りの番。 */
  expose: number
  /** 番のはじめに受けるダメージ。受けるたびに1減る。 */
  poison: number
  /** 攻撃されるたびに返すダメージ。 */
  thorns: number
}

export type Battle = {
  enemyId: EnemyId
  level: Level
  /** 次に敵がする行動の番号。 */
  step: number
  energy: number
  player: Fighter
  enemy: Fighter
  blockEachTurn: number
  poisonEachTurn: number
  drawEachTurn: number
  draw: Card[]
  hand: Card[]
  discard: Card[]
}

/** 名前の付いた状態 */
export type Status = 'power' | 'weak' | 'expose' | 'poison' | 'thorns' | 'blockEachTurn' | 'poisonEachTurn' | 'drawEachTurn'

/** 画面の動きと音に使う、起きたことの1つ。hp と block は、それが起きた直後の値。 */
export type BattleEvent = {
  type: 'hit' | 'poison' | 'guard' | 'heal' | 'good' | 'bad'
  who: Side
  /** 減った体力や、増えた守りの数。状態なら付いた数。 */
  amount: number
  /** 付いた状態 */
  status?: Status
  hp: number
  block: number
}

export const ENERGY = 3
export const DRAW = 5
/** スマホで2段に収まり、文が読める枚数。これより多くは引けない。 */
export const HAND_LIMIT = 6

/** 0以上1未満の数を返す。続きから遊んでも同じ順になるように、呼ぶ側が状態を残す。 */
export type Random = () => number

export function shuffle<T>(items: readonly T[], random: Random): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

const fighter = (hp: number, maxHp: number): Fighter => ({
  hp,
  maxHp,
  block: 0,
  power: 0,
  weak: 0,
  expose: 0,
  poison: 0,
  thorns: 0,
})

export function createBattle(enemyId: EnemyId, level: Level, hp: number, maxHp: number, deck: readonly Card[], random: Random): Battle {
  const enemyHp = Math.round(enemyOf(enemyId).hp * LEVEL_RATES[level].hp)
  const battle: Battle = {
    enemyId,
    level,
    step: 0,
    energy: ENERGY,
    player: fighter(hp, maxHp),
    enemy: fighter(enemyHp, enemyHp),
    blockEachTurn: 0,
    poisonEachTurn: 0,
    drawEachTurn: 0,
    draw: shuffle(deck, random),
    hand: [],
    discard: [],
  }
  drawCards(battle, DRAW, random)
  return battle
}

/** 途中の計算で元の状態を変えないように写す。カードは変わらないので、同じものを使う。 */
export const copyBattle = (battle: Battle): Battle => ({
  ...battle,
  player: { ...battle.player },
  enemy: { ...battle.enemy },
  draw: [...battle.draw],
  hand: [...battle.hand],
  discard: [...battle.discard],
})

function drawCards(battle: Battle, count: number, random: Random) {
  for (let i = 0; i < count && battle.hand.length < HAND_LIMIT; i++) {
    if (battle.draw.length === 0) {
      battle.draw = shuffle(battle.discard, random)
      battle.discard = []
    }
    const card = battle.draw.pop()
    if (!card) return
    battle.hand.push(card)
  }
}

/** 力、脱力、すきを入れた、1回の攻撃のダメージ。 */
export function damageOf(base: number, from: Fighter, to: Fighter): number {
  return Math.floor((base + from.power) * (from.weak > 0 ? 0.75 : 1) * (to.expose > 0 ? 1.5 : 1))
}

/** 敵が次にする行動。難しさに合わせた強さにする。 */
export function nextMove({ enemyId, level, step }: Battle): Move {
  const { moves } = enemyOf(enemyId)
  const move = moves[step % moves.length]
  return move.attack ? { ...move, attack: Math.round(move.attack * LEVEL_RATES[level].attack) } : move
}

const other = (who: Side): Side => (who === 'player' ? 'enemy' : 'player')

function attack(battle: Battle, from: Side, base: number, times: number, events: BattleEvent[]) {
  const attacker = battle[from]
  const target = battle[other(from)]
  for (let i = 0; i < times && attacker.hp > 0 && target.hp > 0; i++) {
    hurt(target, other(from), damageOf(base, attacker, target), events)
    if (target.thorns > 0 && target.hp > 0) hurt(attacker, from, target.thorns, events)
  }
}

function hurt(target: Fighter, who: Side, damage: number, events: BattleEvent[]) {
  const blocked = Math.min(target.block, damage)
  const amount = Math.min(target.hp, damage - blocked)
  target.block -= blocked
  target.hp -= amount
  events.push({ type: 'hit', who, amount, hp: target.hp, block: target.block })
}

function guard(battle: Battle, who: Side, amount: number, events: BattleEvent[]) {
  const target = battle[who]
  target.block += amount
  events.push({ type: 'guard', who, amount, hp: target.hp, block: target.block })
}

function recover(battle: Battle, who: Side, heal: number, events: BattleEvent[]) {
  const target = battle[who]
  const amount = Math.min(heal, target.maxHp - target.hp)
  target.hp += amount
  events.push({ type: 'heal', who, amount, hp: target.hp, block: target.block })
}

function addStatus(battle: Battle, who: Side, status: 'power' | 'weak' | 'expose' | 'poison' | 'thorns', amount: number, events: BattleEvent[]) {
  const target = battle[who]
  target[status] += amount
  const type = status === 'power' || status === 'thorns' ? 'good' : 'bad'
  events.push({ type, who, amount, status, hp: target.hp, block: target.block })
}

function suffer(battle: Battle, who: Side, events: BattleEvent[]) {
  const target = battle[who]
  if (target.poison === 0) return
  const amount = Math.min(target.hp, target.poison)
  target.hp -= amount
  target.poison--
  events.push({ type: 'poison', who, amount, hp: target.hp, block: target.block })
}

export const canPlay = (battle: Battle, card: Card) => specOf(card).cost <= battle.energy

/** 手札の index 番目を使う。battle を書きかえる。 */
export function useCard(battle: Battle, index: number, random: Random): BattleEvent[] {
  const events: BattleEvent[] = []
  const [card] = battle.hand.splice(index, 1)
  const { cost, effect } = specOf(card)
  battle.energy -= cost
  if (effect.energyIfExposed && battle.enemy.expose > 0) battle.energy += effect.energyIfExposed
  battle.energy += effect.energy ?? 0
  if (effect.block) guard(battle, 'player', effect.block, events)
  if (effect.damageByBlock) attack(battle, 'player', battle.player.block, 1, events)
  if (effect.damage) attack(battle, 'player', effect.damage, effect.times ?? 1, events)
  if (effect.heal) recover(battle, 'player', effect.heal, events)
  if (battle.enemy.hp > 0) {
    for (const status of ['poison', 'weak', 'expose'] as const) {
      if (effect[status]) addStatus(battle, 'enemy', status, effect[status], events)
    }
    if (effect.doublePoison && battle.enemy.poison > 0) addStatus(battle, 'enemy', 'poison', battle.enemy.poison, events)
  }
  for (const status of ['power', 'thorns'] as const) {
    if (effect[status]) addStatus(battle, 'player', status, effect[status], events)
  }
  for (const status of ['blockEachTurn', 'poisonEachTurn', 'drawEachTurn'] as const) {
    const amount = effect[status]
    if (!amount) continue
    battle[status] += amount
    events.push({ type: 'good', who: 'player', amount, status, hp: battle.player.hp, block: battle.player.block })
  }
  // 使ったカードを捨てる前に引くので、同じカードをすぐには引き直せない
  if (effect.draw) drawCards(battle, effect.draw, random)
  if (!definitionOf(card).once) battle.discard.push(card)
  return events
}

const tick = (fighter: Fighter, status: 'weak' | 'expose') => (fighter[status] = Math.max(0, fighter[status] - 1))

/** 手札を捨てて敵に番を渡し、敵が行動して、次の自分の番のはじめまで進める。battle を書きかえる。 */
export function passTurn(battle: Battle, random: Random): BattleEvent[] {
  const events: BattleEvent[] = []
  const { player, enemy } = battle
  battle.discard.push(...battle.hand)
  battle.hand = []
  // 脱力は攻撃する側の番が、すきは攻撃される側の番が終わるたびに減る
  tick(player, 'weak')
  tick(enemy, 'expose')

  enemy.block = 0
  suffer(battle, 'enemy', events)
  if (enemy.hp === 0) return events

  const move = nextMove(battle)
  battle.step++
  if (move.attack) attack(battle, 'enemy', move.attack, move.times ?? 1, events)
  if (player.hp === 0 || enemy.hp === 0) return events
  tick(enemy, 'weak')
  tick(player, 'expose')
  if (move.block) guard(battle, 'enemy', move.block, events)
  if (move.heal) recover(battle, 'enemy', move.heal, events)
  if (move.power) addStatus(battle, 'enemy', 'power', move.power, events)
  for (const status of ['poison', 'weak', 'expose'] as const) {
    if (move[status]) addStatus(battle, 'player', status, move[status], events)
  }

  player.block = 0
  suffer(battle, 'player', events)
  if (player.hp === 0) return events
  battle.energy = ENERGY
  if (battle.blockEachTurn > 0) guard(battle, 'player', battle.blockEachTurn, events)
  if (battle.poisonEachTurn > 0) addStatus(battle, 'enemy', 'poison', battle.poisonEachTurn, events)
  drawCards(battle, DRAW + battle.drawEachTurn, random)
  return events
}
