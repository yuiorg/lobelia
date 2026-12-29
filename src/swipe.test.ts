import { expect, it } from 'vitest'
import { SWIPE_DISTANCE, swipeDirection } from './swipe.ts'

it('4つの向きを見分ける', () => {
  expect(swipeDirection(SWIPE_DISTANCE, 0)).toBe('right')
  expect(swipeDirection(-SWIPE_DISTANCE, 0)).toBe('left')
  expect(swipeDirection(0, SWIPE_DISTANCE)).toBe('down')
  expect(swipeDirection(0, -SWIPE_DISTANCE)).toBe('up')
})

it('斜めに動いたら、大きく動いた方の向きにする', () => {
  expect(swipeDirection(40, -25)).toBe('right')
  expect(swipeDirection(25, -40)).toBe('up')
})

it('短い動きは、スワイプとみなさない', () => {
  expect(swipeDirection(SWIPE_DISTANCE - 1, SWIPE_DISTANCE - 1)).toBeNull()
})
