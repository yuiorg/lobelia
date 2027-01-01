import { REELS, TYPES } from './types.ts'
import type { Type } from './types.ts'

/** 1日ぶんのリール。止めた所の絵の id を、まだ回っているリールでは null を入れる。 */
export type Day = { date: string; stops: readonly (string | null)[] }

export const newDay = (date: string): Day => ({ date, stops: REELS.map(() => null) })

/** 見えている位置から、止まる絵の番号を決める。いちばん真ん中に近い絵で止まる。 */
export const nearest = (position: number) => Math.round(position)

/** 番号は止まらずに増えていくので、絵の数で割った余りで絵を決める。 */
export const stopAt = (reel: number, index: number): string => REELS[reel].stops[index % REELS[reel].stops.length].id

/** リールを1本止める。もう止まっていれば、前のまま残す。 */
export const withStop = (day: Day, reel: number, id: string): Day => ({
  ...day,
  stops: day.stops.map((stop, i) => stop ?? (i === reel ? id : null)),
})

/** 全部止まっていれば、そのタイプ。まだなら undefined。 */
export const typeOf = ({ stops }: Day): Type | undefined => TYPES.find(({ key }) => key === stops.join('-'))

const isStop = (reel: number, stop: unknown) => stop === null || REELS[reel].stops.some(({ id }) => id === stop)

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
