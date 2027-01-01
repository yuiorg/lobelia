/** カードは 0 から 51 の番号で表す。13枚ずつ、スペード、ハート、クラブ、ダイヤの順。 */
export type Card = number

/** どのカードの上にも置け、上にどのカードでも置けるカード。 */
export const JOKER: Card = 52

const SUITS = [
  { mark: '♠', name: 'スペード' },
  { mark: '♥', name: 'ハート' },
  { mark: '♣', name: 'クラブ' },
  { mark: '♦', name: 'ダイヤ' },
]
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']

export const suitOf = (card: Card) => Math.floor(card / 13)
/** 1（A）から 13（K） */
export const rankOf = (card: Card) => (card % 13) + 1
export const isRed = (card: Card) => suitOf(card) % 2 === 1

export const rankLabel = (card: Card) => RANKS[rankOf(card) - 1]
/** スマホで絵文字に変わらないように、文字として表示する印（U+FE0E）を付ける。 */
export const suitMark = (suit: number) => `${SUITS[suit].mark}\uFE0E`
export const suitName = (suit: number) => SUITS[suit].name
export const cardName = (card: Card) => (card === JOKER ? 'ジョーカー' : `${suitName(suitOf(card))}の${rankLabel(card)}`)

export function shuffle(random: () => number): Card[] {
  const cards = Array.from({ length: 52 }, (_, i) => i)
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[cards[i], cards[j]] = [cards[j], cards[i]]
  }
  return cards
}
