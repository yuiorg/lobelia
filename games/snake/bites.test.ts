import { expect, it } from 'vitest'
import { BITE_SECONDS, advanceBites, crumbsOf } from './bites.ts'
import type { Bite } from './bites.ts'

const bite: Bite = { cell: { x: 5, y: 5 }, age: 0 }

it('決まった時間がたつと消え、新しい演出は残る', () => {
  const later = advanceBites([bite], BITE_SECONDS / 2)
  expect(later).toHaveLength(1)
  expect(advanceBites([...later, bite], BITE_SECONDS / 2)).toEqual([{ ...bite, age: BITE_SECONDS / 2 }])
})

it('かけらは外へ広がりながら小さくなる', () => {
  const [first, second] = [0.1, 0.4].map((age) => crumbsOf({ ...bite, age })[0])
  expect(Math.hypot(second.dx, second.dy)).toBeGreaterThan(Math.hypot(first.dx, first.dy))
  expect(second.size).toBeLessThan(first.size)
})
