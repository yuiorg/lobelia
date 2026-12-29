import { START_LENGTH } from './snake.ts'
import type { Snake } from './snake.ts'

/** エサ1つの得点。 */
export const FOOD_SCORE = 10

/** 選べる速さごとの、1マス進むのにかかる時間（秒）。start は最初、fastest はいちばん速いとき。 */
export const SPEEDS = {
  slow: { start: 0.2, fastest: 0.1 },
  normal: { start: 0.15, fastest: 0.07 },
  fast: { start: 0.11, fastest: 0.055 },
} as const

export type Speed = keyof typeof SPEEDS

/** エサを1つ食べるごとに、1マス進む時間をこの割合に縮める。 */
const SPEED_UP = 0.97

/** 食べたエサの数。伸びるのはエサを食べたときだけなので、長さから分かる。 */
export function eatenCount(snake: Snake): number {
  return snake.cells.length - START_LENGTH
}

export function scoreOf(snake: Snake): number {
  return eatenCount(snake) * FOOD_SCORE
}

/** 1マス進むのにかかる時間（秒）。伸びるほど短くなり、操作が追いつく速さで止まる。 */
export function stepSecondsOf(snake: Snake, speed: Speed): number {
  const { start, fastest } = SPEEDS[speed]
  return Math.max(start * SPEED_UP ** eatenCount(snake), fastest)
}
