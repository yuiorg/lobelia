import { rankLabel, rankOf, suitOf } from '../../src/cards.ts'
import type { Card } from '../../src/cards.ts'

/** 弱い順。番号が大きいほど強い。 */
export const HAND_NAMES = [
  '役なし',
  'ワンペア',
  'ツーペア',
  'スリーカード',
  'ストレート',
  'フラッシュ',
  'フルハウス',
  'フォーカード',
  'ストレートフラッシュ',
] as const

/** ポーカーでは A がいちばん強い。2 から 14（A）で表す。 */
const powerOf = (card: Card) => (rankOf(card) === 1 ? 14 : rankOf(card))
const powerLabel = (power: number) => rankLabel(power === 14 ? 0 : power - 1)

/**
 * 手の強さを1つの数にする。大きいほど強く、同じ数なら引き分け。
 * 役の番号のあとに、くらべる順に数字を5つ並べた15進数で、使わない所は0にする。
 */
function encode(kind: number, powers: readonly number[]): number {
  let value = kind
  for (let i = 0; i < 5; i++) value = value * 15 + (powers[i] ?? 0)
  return value
}

function decode(strength: number): { kind: number; powers: number[] } {
  const powers: number[] = []
  let rest = strength
  for (let i = 0; i < 5; i++) {
    powers.unshift(rest % 15)
    rest = Math.floor(rest / 15)
  }
  return { kind: rest, powers }
}

/** 持っている数字（ビットで表したもの）の中の、5つ続きのいちばん上。A は 1 としても使える。なければ 0。 */
function straightTop(powers: number): number {
  const bits = powers | (powers & (1 << 14) ? 2 : 0)
  for (let top = 14; top >= 5; top--) if (((bits >> (top - 4)) & 31) === 31) return top
  return 0
}

/** 2枚から7枚のカードで作れる、いちばん強い5枚の強さ。 */
export function strengthOf(cards: readonly Card[]): number {
  const counts = new Uint8Array(15)
  const suits = [0, 0, 0, 0]
  const suitCounts = [0, 0, 0, 0]
  let all = 0
  for (const card of cards) {
    const power = powerOf(card)
    counts[power]++
    all |= 1 << power
    suits[suitOf(card)] |= 1 << power
    suitCounts[suitOf(card)]++
  }
  const flush = suitCounts.findIndex((count) => count >= 5)
  if (flush >= 0) {
    const top = straightTop(suits[flush])
    if (top) return encode(8, [top])
  }
  // 枚数の多い順、同じ枚数なら数字の大きい順に並べる
  const groups: number[][] = [[], [], [], [], []]
  for (let power = 14; power >= 2; power--) if (counts[power]) groups[counts[power]].push(power)
  const [, ones, twos, threes, fours] = groups
  const highest = (count: number, ...except: number[]) => {
    const found: number[] = []
    for (let power = 14; power >= 2 && found.length < count; power--) if (counts[power] && !except.includes(power)) found.push(power)
    return found
  }
  if (fours.length) return encode(7, [fours[0], ...highest(1, fours[0])])
  if (threes.length && (threes.length > 1 || twos.length)) return encode(6, [threes[0], Math.max(threes[1] ?? 0, twos[0] ?? 0)])
  if (flush >= 0) {
    const powers: number[] = []
    for (let power = 14; powers.length < 5; power--) if (suits[flush] & (1 << power)) powers.push(power)
    return encode(5, powers)
  }
  const top = straightTop(all)
  if (top) return encode(4, [top])
  if (threes.length) return encode(3, [threes[0], ...ones.slice(0, 2)])
  if (twos.length > 1) return encode(2, [twos[0], twos[1], ...highest(1, twos[0], twos[1])])
  if (twos.length) return encode(1, [twos[0], ...ones.slice(0, 3)])
  return encode(0, ones.slice(0, 5))
}

export const kindOf = (strength: number) => decode(strength).kind
export const handName = (strength: number) =>
  // いちばん強いストレートフラッシュには、特別な名前がある
  strength === encode(8, [14]) ? 'ロイヤルフラッシュ' : HAND_NAMES[kindOf(strength)]

/** 「ワンペア（K）」のように、役を作っている数字も付ける。expert では、ポーカーの決まった言い方にする。 */
export function describeHand(strength: number, expert = false): string {
  const { kind, powers } = decode(strength)
  const [a, b] = powers.map((power) => (power ? powerLabel(power) : ''))
  if (kind === 2 || kind === 6) return `${handName(strength)}（${a}と${b}）`
  if (kind === 1 || kind === 3 || kind === 7) return `${handName(strength)}（${a}）`
  return kind === 0 ? `${expert ? 'ハイカード' : '役なし'}（${expert ? '' : '最大'}${a}）` : handName(strength)
}

/** 役を作っている数字の数。残りは、同じ役のときだけくらべるカード。 */
const MAIN_POWERS = [0, 1, 2, 1, 1, 5, 2, 1, 1]

/** 勝った手が、次に強い手になぜ勝ったか。 */
export function explainWin(winner: number, loser: number, expert = false): string {
  const [a, b] = [decode(winner), decode(loser)]
  if (a.kind !== b.kind) return b.kind === 0 ? (expert ? '相手はハイカード' : '相手は役なし') : `${handName(loser)}より強い`
  const at = a.powers.findIndex((power, i) => power !== b.powers[i])
  if (at < 0) return '同じ強さ'
  const numbers = `${powerLabel(a.powers[at])}と${powerLabel(b.powers[at])}`
  if (expert) return `${at > 0 && at >= MAIN_POWERS[a.kind] ? 'キッカー' : 'ランク'}の差（${numbers}）`
  if (a.kind === 0) return `どちらも役なしで、${numbers}の差`
  return at < MAIN_POWERS[a.kind] ? `同じ役で、${numbers}の差` : `同じ役で、残りのカードが${numbers}`
}

/** 強さを決めている5枚。カードが5枚なければ、役を作っているカードだけ。 */
export function bestFive(cards: readonly Card[]): Card[] {
  const strength = strengthOf(cards)
  if (cards.length <= 5) return [...cards]
  for (const without of cards) {
    const rest = cards.filter((card) => card !== without)
    if (strengthOf(rest) === strength) return bestFive(rest)
  }
  throw new Error('5枚を選べない')
}

/** 光らせるカード。役に関係のない残りのカードは除く。 */
export function handCards(cards: readonly Card[]): Card[] {
  const { kind, powers } = decode(strengthOf(cards))
  if (kind === 0) return []
  const five = bestFive(cards)
  if (kind >= 4 && kind !== 7) return five
  const main = powers.slice(0, MAIN_POWERS[kind])
  return five.filter((card) => main.includes(powerOf(card)))
}
