/**
 * 遊びのチップ。本物のお金に見えないように、¥や$は付けず、おもちゃの色にする。
 * 読み上げはしないので、いくらかは、そばの文で伝える。
 */
export const CHIPS = [500, 100, 50, 10] as const
export type Chip = (typeof CHIPS)[number]

const COLORS: Record<Chip, string> = { 500: '#7a4fa3', 100: '#d9820b', 50: '#2f8f5b', 10: '#2f6fc4' }

/** チップ1枚の絵。大きさは、置く側で --chip に決める。 */
export const chipHtml = (value: Chip) =>
  `<svg class="chip" data-value="${value}" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="19" fill="${COLORS[value]}"/><circle cx="20" cy="20" r="16.5" fill="none" stroke="#fff" stroke-width="5" stroke-dasharray="8.64 8.64"/><circle cx="20" cy="20" r="12.5" fill="#fff"/><circle cx="20" cy="20" r="18.5" fill="none" stroke="#22304a" stroke-opacity=".35"/><text x="20" y="${value < 100 ? 25 : 24}" text-anchor="middle" font-size="${value < 100 ? 14 : 11.5}" font-weight="800" fill="#22304a">${value}</text></svg>`

/** 額に合わせて、大きいチップから何枚ずつ使うか。10 に満たない端数は出さない。 */
export function chipsFor(amount: number): { value: Chip; count: number }[] {
  let left = amount
  return CHIPS.map((value) => {
    const count = Math.floor(left / value)
    left -= count * value
    return { value, count }
  }).filter(({ count }) => count > 0)
}

/** 高くなりすぎないように、1つの山に見せる枚数。 */
const TALLEST = 6

/** 額に合わせて重ねたチップ。同じ額面を1つの山にする。 */
export const chipStack = (amount: number) =>
  `<span class="chips" aria-hidden="true">${chipsFor(amount)
    .map(({ value, count }) => `<span>${chipHtml(value).repeat(Math.min(count, TALLEST))}</span>`)
    .join('')}</span>`
