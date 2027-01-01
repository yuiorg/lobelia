import { cardName, isRed, rankLabel, suitMark, suitOf } from './cards.ts'
import type { Card } from './cards.ts'

/** カードの表に描く、左上の数字とマークと、大きなマーク。見た目は cards.css にある。 */
export function cardFace(card: Card): string {
  const mark = suitMark(suitOf(card))
  return `<div class="corner">${rankLabel(card)}<span>${mark}</span></div><div class="mark">${mark}</div>`
}

/** 置いて見せるだけのカード1枚。裏向きのカードには、表に何があるかを書かない。 */
export const cardHtml = (card: Card, faceUp = true) =>
  faceUp
    ? `<div class="card${isRed(card) ? ' red' : ''}" role="img" aria-label="${cardName(card)}">${cardFace(card)}</div>`
    : '<div class="card down" role="img" aria-label="裏向きのカード"></div>'
