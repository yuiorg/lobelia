/**
 * 遊びのチップ。本物のお金に見えないように、¥や$は付けず、おもちゃの色にする。
 * 読み上げはしないので、いくらかは、そばの文で伝える。
 */
export const CHIPS = [5000, 1000, 500, 100, 50, 10] as const
export type Chip = (typeof CHIPS)[number]

const COLORS: Record<Chip, string> = { 5000: '#4a5670', 1000: '#c2477f', 500: '#7a4fa3', 100: '#d9820b', 50: '#2f8f5b', 10: '#2f6fc4' }

/** 数字の桁数ごとの、文字の大きさ。 */
const fontSize = (value: Chip) => (value < 100 ? 14 : value < 1000 ? 11.5 : 9.5)

/** チップ1枚の絵。大きさは、置く側で --chip に決める。 */
export const chipHtml = (value: Chip) =>
  `<svg class="chip" data-value="${value}" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="19" fill="${COLORS[value]}"/><circle cx="20" cy="20" r="16.5" fill="none" stroke="#fff" stroke-width="5" stroke-dasharray="8.64 8.64"/><circle cx="20" cy="20" r="12.5" fill="#fff"/><circle cx="20" cy="20" r="18.5" fill="none" stroke="#22304a" stroke-opacity=".35"/><text x="20" y="${value < 100 ? 25 : value < 1000 ? 24 : 23.3}" text-anchor="middle" font-size="${fontSize(value)}" font-weight="800" fill="#22304a">${value}</text></svg>`

/** 額に合わせて、大きいチップから何枚ずつ使うか。10 に満たない端数は出さない。 */
export function chipsFor(amount: number): { value: Chip; count: number }[] {
  let left = amount
  return CHIPS.map((value) => {
    const count = Math.floor(left / value)
    left -= count * value
    return { value, count }
  }).filter(({ count }) => count > 0)
}

/**
 * 持っているチップの見せ方。大きいチップだけにまとめず、小さいチップにもくずして、たくさん持っているように見せる。
 * 1000 なら、500 が1枚、100 が4枚、50 が1枚、10 が5枚。
 */
export function pileOf(amount: number): { value: Chip; count: number }[] {
  let left = amount
  return CHIPS.map((value, i) => {
    // いちばん小さいチップのほかは、1枚分を残して、もっと小さいチップに回す
    const count = Math.max(0, Math.floor(left / value) - (i < CHIPS.length - 1 ? 1 : 0))
    left -= count * value
    return { value, count }
  }).filter(({ count }) => count > 0)
}

/** 高くなりすぎないように、1つの山に見せる枚数。 */
const TALLEST = 6

const stacks = (chips: readonly { value: Chip; count: number }[]) =>
  `<span class="chips" aria-hidden="true">${chips
    .map(({ value, count }) => `<span>${chipHtml(value).repeat(Math.min(count, TALLEST))}</span>`)
    .join('')}</span>`

/** 賭けた額などを、いちばん少ない枚数で重ねたチップ。同じ額面を1つの山にする。 */
export const chipStack = (amount: number) => stacks(chipsFor(amount))

/** 持っているチップを、くずして積んだ山。横に並ぶのは、9990 までは5つまで。 */
export const chipPile = (amount: number) => stacks(pileOf(amount))
