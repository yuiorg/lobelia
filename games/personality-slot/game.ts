import { REELS, TYPES } from './types.ts'
import type { Type } from './types.ts'

/** 1日ぶんのリール。止めた文字を、まだ回っているリールでは null を入れる。 */
export type Day = { date: string; stops: readonly (string | null)[] }

export const newDay = (date: string): Day => ({ date, stops: REELS.map(() => null) })

/** 見えている位置から、止まる文字の番号を決める。いちばん真ん中に近い文字で止まる。 */
export const nearest = (position: number) => Math.round(position)

/** 番号は止まらずに増えていくので、文字の数で割った余りで文字を決める。 */
export const stopAt = (reel: number, index: number): string => REELS[reel][index % REELS[reel].length].letter

/** リールを1本止める。もう止まっていれば、前のまま残す。 */
export const withStop = (day: Day, reel: number, letter: string): Day => ({
  ...day,
  stops: day.stops.map((stop, i) => stop ?? (i === reel ? letter : null)),
})

/** 「ENFP-AC」の形にする。 */
const codeOf = (stops: Day['stops']) => `${stops.slice(0, 4).join('')}-${stops.slice(4).join('')}`

/** 全部止まっていれば、そのタイプ。まだなら undefined。 */
export const typeOf = ({ stops }: Day): Type | undefined => TYPES.find(({ key }) => key === codeOf(stops))

const isStop = (reel: number, stop: unknown) => stop === null || REELS[reel].some(({ letter }) => letter === stop)

/** 保存した文字列から、その日の分を読む。別の日の分や、読めないものは、まだ回していないことにする。 */
export function parseDay(saved: string | null, today: string): Day {
  try {
    const { date, stops } = JSON.parse(saved ?? '') as Day
    if (date === today && Array.isArray(stops) && stops.length === REELS.length && stops.every((stop, i) => isStop(i, stop))) return { date, stops }
  } catch {
    // 下で、新しい日として始める
  }
  return newDay(today)
}

/** 出たことのあるタイプごとの、出た日数と、最後に出た日。 */
export type Found = Readonly<Record<string, { count: number; last: string }>>

export function parseFound(saved: string | null): Found {
  try {
    const all = (JSON.parse(saved ?? '') ?? {}) as Found
    return Object.fromEntries(
      TYPES.flatMap(({ key }) => {
        const found = all[key]
        return Number.isSafeInteger(found?.count) && found.count > 0 && /^\d{4}-\d\d-\d\d$/.test(found.last) ? [[key, found]] : []
      }),
    )
  } catch {
    return {}
  }
}

/** 出たタイプを加える。同じ日に2回数えない。 */
export function addFound(found: Found, key: string, date: string): Found {
  const before = found[key]
  if (before?.last === date) return found
  return { ...found, [key]: { count: (before?.count ?? 0) + 1, last: date } }
}
