/** 毎回同じ順に数を返す乱数。テストで使う。ページの中にも文字列にして渡すので、外の値は使わない。 */
export function seededRandom(): () => number {
  let state = 1
  return () => {
    state = (state * 48271) % 2147483647
    return state / 2147483647
  }
}

const STRIDE = 0x6d2b79f5

/** randomAt に渡す種を作る。 */
export const randomSeed = (random: () => number = Math.random) => Math.floor(random() * 2 ** 32)

/**
 * 種から作る乱数（mulberry32）の、start 個目からを返す。
 * 何手目かで start を決めると、「1手戻す」でやり直しても同じ数が出るので、引き直しにならない。
 */
export function randomAt(seed: number, start: number): () => number {
  let state = (seed + Math.imul(start, STRIDE)) | 0
  return () => {
    state = (state + STRIDE) | 0
    let mixed = Math.imul(state ^ (state >>> 15), state | 1)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32
  }
}
