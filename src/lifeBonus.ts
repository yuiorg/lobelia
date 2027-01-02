import type { Note } from './sound.ts'

/** 「全面クリア！」だけを見せておく秒数。 */
const INTRO_SECONDS = 1.3
/** 残りが1つ飛んでいく秒数。 */
const FLIGHT_SECONDS = 0.45
/** ボーナスの合計を見せておく秒数。 */
const TOTAL_SECONDS = 1.3
/** ゲームオーバーの絵を見せておく秒数。 */
const OVER_SECONDS = 1.1
/** 1つぶんの得点を数え上げる秒数。 */
const COUNT_SECONDS = 0.25

/** intro: 終わったことを知らせる、bonus: 残りを得点に変える、total: ボーナスの合計を見せる、result: 結果の画面 */
export type BonusPart = 'intro' | 'bonus' | 'total' | 'result'

/** 全面クリアのあと、残った数を1つずつ得点に変える演出の、ある時点の様子。 */
export type LifeBonus = {
  part: BonusPart
  /** 今の part になってからの秒数。 */
  seconds: number
  /** 飛んでいる残り。index は何番目か、progress は 0 から 1 までの進み具合。 */
  flights: { index: number; progress: number }[]
  /** 飛び立った数と、着いた数。 */
  launched: number
  arrived: number
  /** 着いた残りの、1つずつの得点。 */
  gained: readonly number[]
  /** 最後に着いてからの秒数。 */
  sinceArrival: number
  /** ここまでに数え上げたボーナス。 */
  counted: number
}

/** 残りが多くても長くならないように、間隔を詰める。 */
const stepOf = (lives: number) => Math.min(0.35, 2.5 / lives)

/** 終わってから結果の画面が出るまでの秒数。lives は得点に変える残りの数で、ゲームオーバーなら 0。 */
export function resultAt(lives: number): number {
  if (lives === 0) return OVER_SECONDS
  return INTRO_SECONDS + stepOf(lives) * (lives - 1) + FLIGHT_SECONDS + TOTAL_SECONDS
}

/** 終わってから seconds 秒後に見せるもの。values は、飛んでいく順に並べた、残り1つずつの得点。 */
export function lifeBonusAt(values: readonly number[], seconds: number): LifeBonus {
  const lives = values.length
  const end = resultAt(lives)
  const ages = values.map((_, i) => seconds - INTRO_SECONDS - i * stepOf(lives))
  const launched = ages.filter((age) => age >= 0).length
  const arrived = ages.filter((age) => age >= FLIGHT_SECONDS).length
  const counted = ages.reduce((sum, age, i) => sum + values[i] * Math.min(Math.max((age - FLIGHT_SECONDS) / COUNT_SECONDS, 0), 1), 0)
  const starts: [BonusPart, number][] = [
    ['result', end],
    ['total', end - TOTAL_SECONDS],
    ['bonus', INTRO_SECONDS],
    ['intro', 0],
  ]
  const [part, start] = starts.find(([part, start]) => seconds >= start && (lives > 0 || part === 'result')) ?? ['intro', 0]
  return {
    part,
    seconds: seconds - start,
    flights: ages.map((age, index) => ({ index, progress: age / FLIGHT_SECONDS })).filter(({ progress }) => progress >= 0 && progress < 1),
    launched,
    arrived,
    gained: values.slice(0, arrived),
    sinceArrival: Math.min(...ages.map((age) => age - FLIGHT_SECONDS).filter((age) => age >= 0), Infinity),
    counted: Math.round(counted / 10) * 10,
  }
}

/** 1つ着くたびに高くなる音。ブロック崩しのコンボの音と同じ高さ。 */
const ARRIVE_FREQUENCIES = [784, 880, 1047, 1175, 1319, 1568, 1760, 2093, 2349, 2637]

/** 残りが count 個目の得点に変わった音。 */
export function bonusNotes(count: number): Note[] {
  const frequency = ARRIVE_FREQUENCIES[Math.min(count, ARRIVE_FREQUENCIES.length) - 1]
  return [{ frequency, to: frequency * 1.5, seconds: 0.16 }]
}
