import { readFileSync, readdirSync } from 'node:fs'
import { beforeEach, expect, it, vi } from 'vitest'
import { SCORINGS, newBests, recentPlays } from './history.ts'
import { parsePlayed } from './played.ts'

const saved = new Map<string, string>()
beforeEach(() => {
  saved.clear()
  vi.stubGlobal('localStorage', { getItem: (key: string) => saved.get(key) ?? null })
})
const store = (key: string, best: unknown[], recent: unknown[] = best) => saved.set(key, JSON.stringify({ best, recent }))
const at = (day: number, hour: number) => new Date(2027, 0, day, hour).getTime()

it('記録を残すゲームは、どれも SCORINGS にあり、key と、小さいほどよいかがゲームと合っている', () => {
  const sources = readdirSync('games').map((game) => ({
    game,
    source: readdirSync(`games/${game}`).filter((name) => /^(main|best)\.ts$/.test(name)).map((name) => readFileSync(`games/${game}/${name}`, 'utf8')).join(''),
  }))
  const recording = sources.filter(({ source }) => source.includes('recordPlay('))
  expect(Object.keys(SCORINGS).sort()).toEqual(recording.map(({ game }) => game).sort())
  for (const { game, source } of recording) {
    expect(source, game).toContain(SCORINGS[game].groups ? `${game}-records-` : `'${game}-records'`)
    expect(SCORINGS[game].lowerIsBetter ?? false, game).toBe(source.includes('lowerIsBetter: true'))
  }
})

it('最近遊んだゲームは新しい順で、遊んだ時刻がなければ記録の日付で補う', () => {
  store('breakout-records', [{ score: 9, date: '2027-01-02' }])
  store('reversi-records-hard', [5], [{ score: -3, date: '2027-01-04' }])
  store('shooting-records', [100])
  const played = { omikuji: at(2, 9), newcomer: at(2, 20), breakout: at(1, 9) }
  expect(recentPlays(['breakout', 'omikuji', 'newcomer', 'reversi', 'shooting', 'solitaire'], played)).toEqual([
    { game: 'reversi', date: '2027-01-04' },
    { game: 'newcomer', date: '2027-01-02' },
    { game: 'omikuji', date: '2027-01-02' },
    { game: 'breakout', date: '2027-01-02' },
  ])
})

it('新記録は1位だけを、ゲームごとにまとめて新しい順に出す。日付のない記録は出さない', () => {
  store('breakout-records', [{ score: 90, date: '2027-01-02' }, { score: 80, date: '2027-01-05' }])
  store('shooting-records', [100, { score: 90, date: '2027-01-05' }])
  store('minesweeper-records-beginner', [{ score: 61_500, date: '2027-01-03' }])
  store('minesweeper-records-expert', [{ score: 200_000, date: '2027-01-04' }])
  store('warehouse-records-13', [{ score: 30, date: '2027-01-01' }])
  expect(newBests(Object.keys(SCORINGS), {})).toEqual([
    {
      game: 'minesweeper',
      date: '2027-01-04',
      bests: [
        { name: '上級', score: '3分20.0秒', date: '2027-01-04' },
        { name: '初級', score: '1分01.5秒', date: '2027-01-03' },
      ],
    },
    { game: 'breakout', date: '2027-01-02', bests: [{ name: '', score: '90点', date: '2027-01-02' }] },
    { game: 'warehouse', date: '2027-01-01', bests: [{ name: '11面', score: '30手', date: '2027-01-01' }] },
  ])
})

it('遊んだ時刻は、壊れた保存でも読めるところだけ読む', () => {
  for (const text of [null, '', '{', 'null', '5', '[]']) expect(parsePlayed(text)).toEqual({})
  expect(parsePlayed('{"breakout":5,"reversi":"a"}')).toEqual({ breakout: 5 })
})
