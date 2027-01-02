import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { dateKey, dateName } from '../../src/date.ts'
import { addDrawn, fortuneOf, parseDrawn, recentDates } from './draw.ts'
import { GAMES, RANKS } from './fortunes.ts'

const days = Array.from({ length: 4000 }, (_, i) => dateKey(new Date(2027, 0, 1 + i, 12)))

it('同じ日の結果は何回引いても同じで、日や端末が変わると変わる', () => {
  expect(fortuneOf('2027-01-01', 'a')).toEqual(fortuneOf('2027-01-01', 'a'))
  const results = (seed: string) => days.slice(0, 20).map((day) => JSON.stringify({ ...fortuneOf(day, seed), date: '' }))
  expect(new Set(results('a')).size).toBe(20)
  expect(results('a')).not.toEqual(results('b'))
})

it('運勢は、決めた割合で出る。ひとことは全部出る', () => {
  const all = days.map((day) => fortuneOf(day, 'a'))
  for (const { name, weight, messages } of RANKS) {
    const some = all.filter(({ rank }) => rank === name)
    expect(Math.abs((some.length / all.length) * 100 - weight), name).toBeLessThan(3)
    expect(new Set(some.map(({ message }) => message))).toEqual(new Set(messages))
  }
  expect(RANKS.reduce((sum, { weight }) => sum + weight, 0)).toBe(100)
  expect(new Set(all.map(({ game }) => game))).toEqual(new Set(Object.keys(GAMES)))
  // 7:00から22:59まで、どの時も出る
  expect(all.every(({ time }) => /^([7-9]|1\d|2[0-2]):[0-5]\d$/.test(time))).toBe(true)
  expect(new Set(all.map(({ time }) => time.split(':')[0])).size).toBe(16)
})

it('今日のゲームは、一覧にあるものだけで、名前もそろっている', () => {
  const list = readFileSync('index.html', 'utf8')
  for (const [folder, name] of Object.entries(GAMES)) expect(list).toContain(`<a href="./games/${folder}/index.html">${name}</a>`)
})

it('日付は端末の時刻で決まり、月や年をまたいでも3日分になる', () => {
  expect(dateKey(new Date(2027, 0, 1, 0, 0))).toBe('2027-01-01')
  expect(dateKey(new Date(2027, 0, 1, 23, 59))).toBe('2027-01-01')
  expect(recentDates(new Date(2027, 0, 1, 0, 5))).toEqual(['2027-01-01', '2026-12-31', '2026-12-30'])
  expect(recentDates(new Date(2028, 2, 1, 23, 59))).toEqual(['2028-03-01', '2028-02-29', '2028-02-28'])
  expect(dateName('2027-01-01')).toBe('1月1日（金）')
})

it('3日分だけ残し、その日の分は最初に引いたものを残す', () => {
  const [a, b, c, d] = ['2027-01-04', '2027-01-03', '2027-01-02', '2027-01-01'].map((day) => fortuneOf(day, 'a'))
  const dates = recentDates(new Date(2027, 0, 4))
  expect(addDrawn([b, c, d], a, dates)).toEqual([a, b, c])
  expect(addDrawn([a, b], { ...a, rank: '凶' }, dates)).toEqual([a, b])
})

it('保存した結果を読み戻す。壊れた分は捨てる', () => {
  const fortune = fortuneOf('2027-01-01', 'a')
  expect(parseDrawn(JSON.stringify([fortune, null, { date: '2027-01-02' }]))).toEqual([fortune])
  for (const broken of [null, '', '{}', 'null', '[']) expect(parseDrawn(broken)).toEqual([])
})

it('数字を出していたころの結果は、ほかを変えずに、数字をいつも同じ時刻に替えて読む', () => {
  const { time: _, ...rest } = fortuneOf('2027-01-02', 'a')
  const old = JSON.stringify([{ ...rest, number: 41 }])
  const [read] = parseDrawn(old)
  expect(read).toEqual({ ...rest, time: expect.stringMatching(/^\d{1,2}:\d\d$/) })
  expect(parseDrawn(old)).toEqual([read])
  expect(parseDrawn(JSON.stringify([read]))).toEqual([read])
})
