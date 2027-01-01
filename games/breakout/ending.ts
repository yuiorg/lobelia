import { BONUS_PER_LIFE } from './game.ts'
import type { Records } from '../../src/records.ts'
import { RECORD_COUNT, scoreOf } from '../../src/records.ts'

/** 「全面クリア！」だけを見せておく秒数。 */
const INTRO_SECONDS = 1.3
/** ボールが1個飛んでいく秒数。 */
const FLIGHT_SECONDS = 0.45
/** ボーナスの合計を見せておく秒数。 */
const TOTAL_SECONDS = 1.3
/** ゲームオーバーの絵を見せておく秒数。 */
const OVER_SECONDS = 1.1
/** 1個ぶんの得点を数え上げる秒数。 */
const COUNT_SECONDS = 0.25
/** 結果の画面が出てから、次へ進めるようになるまでの秒数。続けて押したときに、見ないまま次が始まらないようにする。 */
const REST_SECONDS = 0.7

/** intro: 終わったことを知らせる、bonus: ボールを得点に変える、total: ボーナスの合計を見せる、result: 結果の画面 */
export type EndingPart = 'intro' | 'bonus' | 'total' | 'result'

export type Ending = {
  part: EndingPart
  /** 今の part になってからの秒数。 */
  seconds: number
  /** 飛んでいるボールの、0 から 1 までの進み具合。 */
  flights: number[]
  /** 飛び立った数と、着いた数。 */
  launched: number
  arrived: number
  /** ここまでに数え上げたボーナス。 */
  counted: number
  /** 次のゲームに進めるか。 */
  ready: boolean
}

/** 残りが多くても長くならないように、間隔を詰める。 */
const stepOf = (balls: number) => Math.min(0.35, 2.5 / balls)

/** 終わってから結果の画面が出るまでの秒数。balls は得点に変えるボールの数で、ゲームオーバーなら 0。 */
export function resultAt(balls: number): number {
  if (balls === 0) return OVER_SECONDS
  return INTRO_SECONDS + stepOf(balls) * (balls - 1) + FLIGHT_SECONDS + TOTAL_SECONDS
}

/** 終わってから seconds 秒後に見せるもの。 */
export function endingAt(balls: number, seconds: number): Ending {
  const end = resultAt(balls)
  const ages = Array.from({ length: balls }, (_, i) => seconds - INTRO_SECONDS - i * stepOf(balls))
  const launched = ages.filter((age) => age >= 0).length
  const arrived = ages.filter((age) => age >= FLIGHT_SECONDS).length
  const counted = ages.reduce((sum, age) => sum + Math.min(Math.max((age - FLIGHT_SECONDS) / COUNT_SECONDS, 0), 1), 0)
  const starts: [EndingPart, number][] = [
    ['result', end],
    ['total', end - TOTAL_SECONDS],
    ['bonus', INTRO_SECONDS],
    ['intro', 0],
  ]
  const [part, start] = starts.find(([part, start]) => seconds >= start && (balls > 0 || part === 'result')) ?? ['intro', 0]
  return {
    part,
    seconds: seconds - start,
    flights: ages.filter((age) => age >= 0 && age < FLIGHT_SECONDS).map((age) => age / FLIGHT_SECONDS),
    launched,
    arrived,
    counted: Math.round((counted * BONUS_PER_LIFE) / 10) * 10,
    ready: seconds >= end + REST_SECONDS,
  }
}

/** 得点は 10 点ずつ増える。同じ得点なら、前からある記録のほうが上になる。 */
const SCORE_STEP = 10

/** 最高記録の中で、今回がどうだったかを伝える文。rank は 0 が1位で、入らなければ -1。 */
export function rankText({ best }: Records, rank: number, score: number): string {
  if (rank === 0) return '新記録！'
  if (rank > 0) return `${rank + 1}位に入りました！`
  const last = best[RECORD_COUNT - 1]
  return last === undefined ? '' : `あと${scoreOf(last) - score + SCORE_STEP}点で${RECORD_COUNT}位`
}
