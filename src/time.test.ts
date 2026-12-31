import { describe, expect, it } from 'vitest'
import { clockTime, formatTime } from './time.ts'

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

describe('clockTime', () => {
  it('分と秒を、時計の形で書く', () => {
    expect(clockTime(0)).toBe('0:00')
    expect(clockTime(59_999)).toBe('0:59')
    expect(clockTime(754_000)).toBe('12:34')
    expect(clockTime(65_300, 1)).toBe('1:05.3')
  })
})
