import { describe, expect, it } from 'vitest'
import { formatTime } from './time.ts'

describe('formatTime', () => {
  it('1分未満は秒だけ、1分以上は分と2桁の秒で表す', () => {
    expect(formatTime(0)).toBe('0秒')
    expect(formatTime(59_999)).toBe('59秒')
    expect(formatTime(60_000)).toBe('1分00秒')
    expect(formatTime(754_000)).toBe('12分34秒')
  })

  it('小数を付けても、切り捨てて60秒にはしない', () => {
    expect(formatTime(5_390, 1)).toBe('5.3秒')
    expect(formatTime(59_999, 1)).toBe('59.9秒')
    expect(formatTime(65_300, 1)).toBe('1分05.3秒')
  })
})
