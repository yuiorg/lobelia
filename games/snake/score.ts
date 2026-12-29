import { START_LENGTH } from './snake.ts'
import type { Snake } from './snake.ts'

/** エサ1つの得点。 */
const FOOD_SCORE = 10

/** 1マス進むのにかかる時間（秒）。最初と、いちばん速いとき。 */
export const SLOWEST_STEP = 0.15
export const FASTEST_STEP = 0.07

/** エサを1つ食べるごとに、1マス進む時間をこの割合に縮める。 */
const SPEED_UP = 0.97

/** 食べたエサの数。伸びるのはエサを食べたときだけなので、長さから分かる。 */
const eatenCount = (snake: Snake) => snake.cells.length - START_LENGTH

export function scoreOf(snake: Snake): number {
  return eatenCount(snake) * FOOD_SCORE
}

/** 1マス進むのにかかる時間（秒）。伸びるほど短くなり、操作が追いつく速さで止まる。 */
export function stepSecondsOf(snake: Snake): number {
  return Math.max(SLOWEST_STEP * SPEED_UP ** eatenCount(snake), FASTEST_STEP)
}
