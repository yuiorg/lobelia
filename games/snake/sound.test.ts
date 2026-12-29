import { expect, it } from 'vitest'
import { notesFor } from './sound.ts'

const eat = (count: number) => notesFor({ type: 'eat', count })[0].frequency

it('食べるたびに音が高くなり、いちばん高い音で止まる', () => {
  for (let count = 2; count <= 8; count++) expect(eat(count)).toBeGreaterThan(eat(count - 1))
  expect(eat(9)).toBe(eat(8))
  expect(eat(396)).toBe(eat(8))
})

it('終わったときは下がり、クリアのときは上がる', () => {
  const over = notesFor({ type: 'over' }).map((note) => note.frequency)
  const cleared = notesFor({ type: 'cleared' }).map((note) => note.frequency)
  expect(over).toEqual(over.toSorted((a, b) => b - a))
  expect(cleared).toEqual(cleared.toSorted((a, b) => a - b))
})
