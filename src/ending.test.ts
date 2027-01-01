import { expect, it } from 'vitest'
import { COUNT_MS, ENDING_NOTES, countedScore } from './ending.ts'
import { checkSounds } from './soundCheck.ts'

it('得点は0から増え続け、ちょうどの値で止まる', () => {
  const counts = Array.from({ length: 11 }, (_, i) => countedScore(12344, (COUNT_MS * i) / 10))
  expect(counts).toEqual(counts.toSorted((a, b) => a - b))
  expect([counts[0], counts[10], countedScore(12344, COUNT_MS * 5)]).toEqual([0, 12344, 12344])
})

checkSounds(ENDING_NOTES)
