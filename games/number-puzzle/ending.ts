import type { Entry, Records } from '../../src/records.ts'
import { RECORD_COUNT, scoreOf } from '../../src/records.ts'

/** 終わった盤面だけを見せておく時間（ミリ秒）。 */
export const LOOK_MS = 1500
/** 得点を数え上げる時間（ミリ秒）。 */
export const COUNT_MS = 900

/** 数え始めて elapsed ミリ秒後に見せる得点。だんだんゆっくりになる。 */
export function countedScore(score: number, elapsed: number): number {
  const rest = 1 - Math.min(elapsed / COUNT_MS, 1)
  return Math.round(score * (1 - rest ** 3))
}

/** 合わさってできた数字が得点になるので、得点は4点ずつ増える。 */
const SCORE_STEP = 4

/** 最高記録の中で、今回がどうだったかを伝える文。rank は 0 が1位で、入らなければ -1。 */
export function rankText({ best }: Records, rank: number, played: Entry): string {
  if (rank === 0) return '新記録！'
  if (rank > 0) return `${rank + 1}位に入りました！`
  const score = scoreOf(played)
  const same = best.findIndex((entry) => scoreOf(entry) === score)
  if (same >= 0) return `${same + 1}位と同じ得点！`
  const last = best[RECORD_COUNT - 1]
  return last === undefined ? '' : `あと${scoreOf(last) - score + SCORE_STEP}点で${RECORD_COUNT}位`
}
