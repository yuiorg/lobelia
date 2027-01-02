import { beforeEach, expect, it, vi } from 'vitest'
import { loadRecords } from '../../src/records.ts'
import { BEST_KEY, RECORDS_KEY, inheritRecords } from './best.ts'

const saved = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (key: string) => saved.get(key) ?? null,
  setItem: (key: string, value: string) => void saved.set(key, value),
})
beforeEach(() => saved.clear())

it('難しさごとの記録を、よい順にまとめて引き継ぎ、前の記録も残す', () => {
  saved.set('shooting-records-easy', JSON.stringify({ best: [5000, 1000], recent: [1000, 5000] }))
  saved.set('shooting-records-hard', JSON.stringify({ best: [7000], recent: [7000] }))
  // 途中で閉じた回の最高得点は、記録の一覧に入っていない
  saved.set('shooting-best-normal', '6000')
  saved.set('shooting-difficulty', 'easy')
  const before = [...saved]
  inheritRecords()
  expect(loadRecords({ key: RECORDS_KEY })).toEqual({ best: [7000, 6000, 5000], recent: [1000, 5000] })
  expect(saved.get(BEST_KEY)).toBe('7000')
  expect([...saved]).toEqual(expect.arrayContaining(before))
})

it('一度引き継いだら、新しい記録を上書きしない。前の記録がなければ、何も作らない', () => {
  inheritRecords()
  expect(saved.size).toBe(0)
  saved.set('shooting-best-easy', '5000')
  saved.set(RECORDS_KEY, JSON.stringify({ best: [300], recent: [300] }))
  inheritRecords()
  expect(loadRecords({ key: RECORDS_KEY }).best).toEqual([300])
})
