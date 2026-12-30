/** 毎回同じ順に数を返す乱数。テストで使う。ページの中にも文字列にして渡すので、外の値は使わない。 */
export function seededRandom(): () => number {
  let state = 1
  return () => {
    state = (state * 48271) % 2147483647
    return state / 2147483647
  }
}
