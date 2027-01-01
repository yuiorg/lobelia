export const LEVELS = ['easy', 'normal', 'hard'] as const
export type Level = (typeof LEVELS)[number]

/** 数字の桁数と、1つの数字を見せる間隔（ミリ秒）。正解するたびに、fastest になるまで速くなる。 */
const RULES: Record<Level, { digits: number; interval: number; fastest: number }> = {
  easy: { digits: 1, interval: 1000, fastest: 300 },
  normal: { digits: 2, interval: 1500, fastest: 400 },
  hard: { digits: 3, interval: 2000, fastest: 500 },
}
const FIRST_COUNT = 3
const MAX_COUNT = 15
/** 1問正解するごとに、間隔をこの割合に縮める。 */
const SPEED_UP = 0.94

/** cleared は正解した数。 */
export type Game = { level: Level; cleared: number; numbers: readonly number[] }

/** 2問正解するごとに、数字が1つ増える。 */
export const countOf = (cleared: number) => Math.min(FIRST_COUNT + Math.floor(cleared / 2), MAX_COUNT)

export function intervalOf({ level, cleared }: Pick<Game, 'level' | 'cleared'>): number {
  const { interval, fastest } = RULES[level]
  return Math.round(Math.max(interval * SPEED_UP ** cleared, fastest))
}

/** 同じ数字が続くと、切り替わったことがわかりにくいので、続かないようにする。 */
function createNumbers(level: Level, count: number, random: () => number): number[] {
  const min = 10 ** (RULES[level].digits - 1)
  const range = 9 * min
  const numbers: number[] = []
  while (numbers.length < count) {
    const number = min + Math.floor(random() * range)
    if (number !== numbers.at(-1)) numbers.push(number)
  }
  return numbers
}

const ask = (level: Level, cleared: number, random: () => number): Game => ({
  level,
  cleared,
  numbers: createNumbers(level, countOf(cleared), random),
})

export const createGame = (level: Level, random: () => number) => ask(level, 0, random)

export const totalOf = ({ numbers }: Game) => numbers.reduce((sum, number) => sum + number, 0)

/** 正解したので、次の問題へ進む。 */
export const advance = (game: Game, random: () => number) => ask(game.level, game.cleared + 1, random)

/** 見ている途中で止めたとき。止めて考える時間を作れないように、問題を変える。 */
export const interrupt = (game: Game, random: () => number) => ask(game.level, game.cleared, random)
