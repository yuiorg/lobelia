import { REELS, TYPES } from './types.ts'
import type { Type } from './types.ts'

/** 1日ぶんの6文字。まだ回していない日は、どれも null。 */
export type Day = { date: string; stops: readonly (string | null)[] }

export const newDay = (date: string): Day => ({ date, stops: REELS.map(() => null) })

/** 「ENFP-AC」の形にする。 */
const codeOf = (stops: Day['stops']) => `${stops.slice(0, 4).join('')}-${stops.slice(4).join('')}`

/** key の文字を、リールの順に1つずつ。 */
const lettersOf = ({ key }: Type) => [...key.replace('-', '')]

/**
 * タイプを、集計の割合（share）に合わせた確率で決める。
 * 1文字ずつ止めていたころに途中で閉じた日は、止めた文字を残し、それに合うタイプの中から決める。
 */
export function spin(day: Day, random: () => number = Math.random): Day {
  const possible = TYPES.filter((type) => lettersOf(type).every((letter, i) => (day.stops[i] ?? letter) === letter))
  let rest = random() * possible.reduce((sum, { share }) => sum + share, 0)
  const type = possible.find(({ share }) => (rest -= share) < 0)!
  return { ...day, stops: lettersOf(type) }
}

/** 全部決まっていれば、そのタイプ。まだなら undefined。 */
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
