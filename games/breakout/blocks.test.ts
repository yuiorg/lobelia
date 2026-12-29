import { expect, it } from 'vitest'
import { BLOCK, createBlocks } from './blocks.ts'
import { FIELD } from './paddle.ts'

it('5段8列を、左右の余白をそろえて重ならないように並べる', () => {
  const blocks = createBlocks()
  expect(blocks).toHaveLength(40)
  const left = Math.min(...blocks.map((b) => b.x))
  const right = Math.max(...blocks.map((b) => b.x + BLOCK.width))
  expect(left).toBeCloseTo(FIELD.width - right)
  for (const a of blocks) {
    for (const b of blocks) {
      if (a === b) continue
      const apart = Math.abs(a.x - b.x) >= BLOCK.width || Math.abs(a.y - b.y) >= BLOCK.height
      expect(apart).toBe(true)
    }
  }
})
