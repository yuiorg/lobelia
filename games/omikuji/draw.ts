import { COLORS, GAMES, RANKS } from './fortunes.ts'

/** 1日ぶんの結果。あとで文を直しても、引いた日の結果が変わらないように、番号ではなく文のまま残す。 */
export type Fortune = { date: string; rank: string; message: string; color: string; number: number; game: string }

/** 結果を見せる日数。今日を含む。 */
export const KEPT_DAYS = 3

/** 端末の日付で「2027-01-01」の形にする。 */
export function dateKey(date: Date): string {
  const two = (value: number) => String(value).padStart(2, '0')
  return `${String(date.getFullYear()).padStart(4, '0')}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
}

/** 今日、昨日、おとといの順。時差のある地域で夏時間に変わる日も、1日ずつずれるようにする。 */
export const recentDates = (now: Date): string[] =>
  Array.from({ length: KEPT_DAYS }, (_, ago) => dateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - ago, 12)))

/** 「1月1日（金）」の形にする。 */
export function dateName(key: string): string {
  const [year, month, day] = key.split('-').map(Number)
  return `${month}月${day}日（${'日月火水木金土'[new Date(year, month - 1, day, 12).getDay()]}）`
}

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
    number: 1 + Math.floor(random() * 99),
    game: pick(Object.keys(GAMES)),
  }
}

const isFortune = (value: unknown): value is Fortune => {
  const fortune = value as Fortune | null
  return (
    typeof fortune === 'object' &&
    fortune !== null &&
    [fortune.date, fortune.rank, fortune.message, fortune.color, fortune.game].every((text) => typeof text === 'string') &&
    Number.isSafeInteger(fortune.number)
  )
}

/** 保存した文字列を、引いた結果の一覧に戻す。読めないものは捨てる。 */
export function parseDrawn(saved: string | null): Fortune[] {
  try {
    const all: unknown = JSON.parse(saved ?? '')
    return Array.isArray(all) ? all.filter(isFortune) : []
  } catch {
    return []
  }
}

/** 引いた結果を加え、見せなくなった日の分を消す。その日の分がもうあれば、前のまま残す。 */
export function addDrawn(drawn: readonly Fortune[], fortune: Fortune, dates: readonly string[]): Fortune[] {
  const kept = drawn.filter(({ date }) => dates.includes(date))
  return kept.some(({ date }) => date === fortune.date) ? kept : [fortune, ...kept]
}
