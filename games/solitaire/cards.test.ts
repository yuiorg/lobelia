import { expect, it } from 'vitest'
import { JOKER, cardName } from './cards.ts'

it('ジョーカーにも名前がある', () => {
  expect([0, JOKER].map(cardName)).toEqual(['スペードのA', 'ジョーカー'])
})
