import { cardName as nameOf } from '../../src/cards.ts'
import type { Card } from '../../src/cards.ts'

export { isRed, rankLabel, rankOf, shuffle, suitMark, suitOf } from '../../src/cards.ts'
export type { Card } from '../../src/cards.ts'

/** どのカードの上にも置け、上にどのカードでも置けるカード。 */
export const JOKER: Card = 52

export const cardName = (card: Card) => (card === JOKER ? 'ジョーカー' : nameOf(card))
