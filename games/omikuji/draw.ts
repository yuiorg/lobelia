import { dateKey } from '../../src/date.ts'
import { COLORS, GAMES, RANKS } from './fortunes.ts'

/** 1日ぶんの結果。time はラッキータイムで、「15:24」の形。あとで文を直しても、引いた日の結果が変わらないように、番号ではなく文のまま残す。 */
export type Fortune = { date: string; rank: string; message: string; color: string; time: string; game: string }

/** 結果を見せる日数。今日を含む。 */
export const KEPT_DAYS = 3

/** 今日、昨日、おとといの順。時差のある地域で夏時間に変わる日も、1日ずつずれるようにする。 */
export const recentDates = (now: Date): string[] =>
  Array.from({ length: KEPT_DAYS }, (_, ago) => dateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - ago, 12)))

/** 文字列から決まる乱数。同じ文字列なら、いつも同じ順に数を返す。 */
function randomFrom(text: string): () => number {
  let state = 2166136261
  for (const char of text) state = Math.imul(state ^ char.codePointAt(0)!, 16777619)
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), state | 1)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}

/** ラッキータイム。寝ている人が多い時間は避けて、7:00から22:59までにする。 */
function luckyTime(random: () => number): string {
  const minutes = (7 + random() * 16) * 60
  return `${Math.floor(minutes / 60)}:${String(Math.floor(minutes % 60)).padStart(2, '0')}`
}

/** その日の結果。日付と、端末ごとに違う seed だけで決まるので、何回引いても同じになる。 */
export function fortuneOf(date: string, seed: string): Fortune {
  const random = randomFrom(`${date} ${seed}`)
  const pick = <T>(all: readonly T[]) => all[Math.floor(random() * all.length)]
  const total = RANKS.reduce((sum, { weight }) => sum + weight, 0)
  let rest = random() * total
  const rank = RANKS.find(({ weight }) => (rest -= weight) < 0)!
  return {
    date,
    rank: rank.name,
    message: pick<string>(rank.messages),
    color: pick(Object.keys(COLORS)),
    time: luckyTime(random),
    game: pick(Object.keys(GAMES)),
  }
}

/** ラッキータイムの代わりに数字を出していたころの結果に、時刻を付ける。同じ結果からは、いつも同じ時刻になる。 */
function addTime(value: unknown): unknown {
  const old = value as (Partial<Fortune> & { number?: unknown }) | null
  if (typeof old?.number !== 'number' || old.time !== undefined) return value
  const { number, ...rest } = old
  return { ...rest, time: luckyTime(randomFrom(`${old.date} ${number}`)) }
}

const isFortune = (value: unknown): value is Fortune => {
  const fortune = value as Fortune | null
  return (
    typeof fortune === 'object' &&
    fortune !== null &&
    [fortune.date, fortune.rank, fortune.message, fortune.color, fortune.time, fortune.game].every((text) => typeof text === 'string')
  )
}

/** 保存した文字列を、引いた結果の一覧に戻す。読めないものは捨てる。 */
export function parseDrawn(saved: string | null): Fortune[] {
  try {
    const all: unknown = JSON.parse(saved ?? '')
    return Array.isArray(all) ? all.map(addTime).filter(isFortune) : []
  } catch {
    return []
  }
}

/** 引いた結果を加え、見せなくなった日の分を消す。その日の分がもうあれば、前のまま残す。 */
export function addDrawn(drawn: readonly Fortune[], fortune: Fortune, dates: readonly string[]): Fortune[] {
  const kept = drawn.filter(({ date }) => dates.includes(date))
  return kept.some(({ date }) => date === fortune.date) ? kept : [fortune, ...kept]
}
