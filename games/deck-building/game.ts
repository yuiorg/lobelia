import { canPlay, copyBattle, createBattle, passTurn, shuffle, useCard } from './battle.ts'
import type { Battle, BattleEvent, Random } from './battle.ts'
import { REWARDS, starterDeck } from './cards.ts'
import type { Card } from './cards.ts'
import { FIGHTS, FIGHTS_PER_PLACE, PLACES } from './enemies.ts'
import type { EnemyId, Level } from './enemies.ts'

/** battle は戦い、reward は勝ったあとのカード選び、camp は休憩。won と lost で終わる。 */
export type Phase = 'battle' | 'reward' | 'camp' | 'won' | 'lost'

/** 1回の冒険。変えるときは、いつも新しいものを作る。 */
export type Game = {
  level: Level
  /** 乱数の状態。保存しておくので、閉じて開き直しても、引くカードは変わらない。 */
  seed: number
  /** 何戦目か。0から数える。 */
  fight: number
  hp: number
  deck: readonly Card[]
  phase: Phase
  /** 終わった戦いも、次が始まるまで残す。 */
  battle: Battle
  /** reward のときに選べるカード。 */
  offers: readonly Card[]
}

export type Step = { game: Game; events: readonly BattleEvent[] }

export const MAX_HP = 60
const OFFERS = 3
/** 戦いに勝つたびに戻る体力。 */
export const WIN_HEAL = 5
/** 休憩で「休む」を選ぶと戻る体力。 */
export const REST_HEAL = 24

/** その戦いのあとに休憩があるか。それぞれの場所の、ボスの前と後にある。 */
const hasCamp = (fight: number) => fight % FIGHTS_PER_PLACE !== 0
export const isBoss = (fight: number) => fight % FIGHTS_PER_PLACE === FIGHTS_PER_PLACE - 1
export const placeOf = (fight: number) => PLACES[Math.floor(fight / FIGHTS_PER_PLACE)]

/** seed は 1 から 2147483646 まで。 */
export const SEED_LIMIT = 2147483647
export const toSeed = (random: number) => 1 + Math.floor(random * (SEED_LIMIT - 1))

function randomOf(game: { seed: number }): Random {
  return () => {
    game.seed = (game.seed * 48271) % SEED_LIMIT
    return game.seed / SEED_LIMIT
  }
}

function enemyFor(fight: number, previous: EnemyId | null, random: Random): EnemyId {
  const { enemies, boss } = placeOf(fight)
  if (isBoss(fight)) return boss
  const rest = enemies.filter((id) => id !== previous)
  return rest[Math.floor(random() * rest.length)]
}

export function startGame(level: Level, seed: number): Game {
  const base = { level, seed, fight: 0, hp: MAX_HP, deck: starterDeck(), phase: 'battle' as const, offers: [] }
  const random = randomOf(base)
  const battle = createBattle(enemyFor(0, null, random), level, MAX_HP, MAX_HP, base.deck, random)
  return { ...base, battle }
}

function nextFight(before: Game): Game {
  const game: Game = { ...before, fight: before.fight + 1, phase: 'battle', offers: [] }
  const random = randomOf(game)
  const enemy = enemyFor(game.fight, before.battle.enemyId, random)
  game.battle = createBattle(enemy, game.level, game.hp, MAX_HP, game.deck, random)
  return game
}

function act(before: Game, change: (battle: Battle, random: Random) => BattleEvent[]): Step {
  const game: Game = { ...before, battle: copyBattle(before.battle) }
  const random = randomOf(game)
  const events = change(game.battle, random)
  const { player, enemy } = game.battle
  game.hp = player.hp
  if (player.hp === 0) game.phase = 'lost'
  else if (enemy.hp === 0) {
    if (game.fight === FIGHTS - 1) game.phase = 'won'
    else {
      game.phase = 'reward'
      game.hp = Math.min(MAX_HP, game.hp + WIN_HEAL)
      // ボスに勝つと、はじめから強化されたカードが出る
      game.offers = shuffle(REWARDS, random)
        .slice(0, OFFERS)
        .map((id) => ({ id, up: isBoss(game.fight) }))
    }
  }
  return { game, events }
}

/** 手札の index 番目を使う。使えなければ null。 */
export function play(game: Game, index: number): Step | null {
  const card = game.battle.hand[index]
  if (game.phase !== 'battle' || !card || !canPlay(game.battle, card)) return null
  return act(game, (battle, random) => useCard(battle, index, random))
}

export function endTurn(game: Game): Step | null {
  return game.phase === 'battle' ? act(game, passTurn) : null
}

/** 勝ったあとのカードを選ぶ。null なら、もらわずに進む。 */
export function choose(game: Game, index: number | null): Game | null {
  if (game.phase !== 'reward') return null
  const card = index === null ? null : game.offers[index]
  if (card === undefined) return null
  const next: Game = { ...game, offers: [], deck: card ? [...game.deck, card] : game.deck }
  return hasCamp(game.fight) ? { ...next, phase: 'camp' } : nextFight(next)
}

export function rest(game: Game): Game | null {
  if (game.phase !== 'camp') return null
  return nextFight({ ...game, hp: Math.min(MAX_HP, game.hp + REST_HEAL) })
}

export function upgrade(game: Game, index: number): Game | null {
  const card = game.deck[index]
  if (game.phase !== 'camp' || !card || card.up) return null
  return nextFight({ ...game, deck: game.deck.with(index, { ...card, up: true }) })
}

export function discard(game: Game, index: number): Game | null {
  if (game.phase !== 'camp' || !game.deck[index]) return null
  return nextFight({ ...game, deck: game.deck.toSpliced(index, 1) })
}
