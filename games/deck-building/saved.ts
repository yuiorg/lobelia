import type { Battle, Fighter } from './battle.ts'
import { isCardId } from './cards.ts'
import type { Card } from './cards.ts'
import { FIGHTS, LEVELS, isEnemyId } from './enemies.ts'
import { MAX_HP, SEED_LIMIT } from './game.ts'
import type { Game } from './game.ts'

export const formatGame = (game: Game) => JSON.stringify(game)

type Fields<T> = Partial<Record<keyof T, unknown>>
const isFields = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null
const isCount = (value: unknown, max = 9999) => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= max
const isCards = (value: unknown): value is Card[] =>
  Array.isArray(value) && value.every((card) => isFields(card) && isCardId(card.id) && typeof card.up === 'boolean')
const isLevel = (value: unknown) => LEVELS.some((level) => level === value)

function isFighter(value: unknown): value is Fighter {
  if (!isFields(value)) return false
  const { hp, maxHp, block, power, weak, expose, poison, thorns }: Fields<Fighter> = value
  return [hp, block, power, weak, expose, poison, thorns].every((n) => isCount(n)) && isCount(maxHp) && (hp as number) <= (maxHp as number)
}

function isBattle(value: unknown): value is Battle {
  if (!isFields(value)) return false
  const b: Fields<Battle> = value
  return (
    isEnemyId(b.enemyId) &&
    isLevel(b.level) &&
    [b.step, b.energy, b.blockEachTurn, b.poisonEachTurn, b.drawEachTurn].every((n) => isCount(n)) &&
    isFighter(b.player) &&
    isFighter(b.enemy) &&
    [b.draw, b.hand, b.discard].every(isCards)
  )
}

/** 保存した冒険に戻す。なかったり、壊れていたり、終わっていたりしたら null。 */
export function parseGame(saved: string | null): Game | null {
  let value: unknown
  try {
    value = JSON.parse(saved ?? '')
  } catch {
    return null
  }
  if (!isFields(value)) return null
  const g: Fields<Game> = value
  const valid =
    isLevel(g.level) &&
    isCount(g.seed, SEED_LIMIT - 1) &&
    g.seed !== 0 &&
    isCount(g.fight, FIGHTS - 1) &&
    isCount(g.hp, MAX_HP) &&
    g.hp !== 0 &&
    isCards(g.deck) &&
    isBattle(g.battle) &&
    isCards(g.offers) &&
    ((g.phase === 'battle' && g.battle.enemy.hp > 0) || (g.phase === 'reward' && g.offers.length > 0) || g.phase === 'camp')
  return valid ? (value as Game) : null
}

/** ある難しさでの記録。best は、いちばん多く勝った戦いの数。 */
export type History = { clears: number; best: number }

export function parseRecord(saved: string | null): History {
  const match = /^(\d{1,9})-(\d)$/.exec(saved ?? '')
  const [clears, best] = match ? match.slice(1).map(Number) : [0, 0]
  return { clears, best: Math.min(best, FIGHTS) }
}

/** 3つずつ並べる記録での、1回の冒険の点。勝った数で比べ、クリアどうしなら残った体力で比べる。 */
export const toScore = (wins: number, hp: number) => wins * 100 + (wins === FIGHTS ? hp : 0)
export const reachedOf = (score: number) => ({ wins: Math.floor(score / 100), hp: score % 100 })

export const formatRecord = ({ clears, best }: History) => `${clears}-${best}`

/** 画面に出す記録。まだ1つも勝っていなければ空にする。 */
export function describeRecord({ clears, best }: History): string {
  if (clears > 0) return `クリア${clears}回`
  return best > 0 ? `最高${best}勝` : ''
}
