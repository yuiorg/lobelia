import { expect, it } from 'vitest'
import { toEntry } from '../../src/records.ts'
import { rankText } from './ending.ts'

it('順位に入ったか、同じ得点か、3位まであと何点かを伝える', () => {
  const records = { best: [5000, toEntry(3000, 2), 1000], recent: [] }
  expect(rankText(records, 0, 5000)).toBe('新記録！')
  expect(rankText(records, 2, 1000)).toBe('3位に入りました！')
  expect(rankText(records, -1, toEntry(3000, 5))).toBe('2位と同じ得点！')
  expect(rankText(records, -1, 400)).toBe('あと604点で3位')
  expect(rankText({ best: [], recent: [] }, -1, 0)).toBe('')
})
