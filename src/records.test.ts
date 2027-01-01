import { expect, it } from 'vitest'
import { addPlay, loadRecords, parseRecords, recordPlay } from './records.ts'
import type { Records } from './records.ts'

const EMPTY: Records = { best: [], recent: [] }
const play = (score: number, joker = false) => ({ score, joker })
const after = (...plays: ReturnType<typeof play>[]) => plays.reduce((records, each) => addPlay(records, each).records, EMPTY)

it('最高記録は高い順、直近の記録は新しい順に、3つずつ残る', () => {
  expect(after(play(5), play(9), play(2), play(7))).toEqual({ best: [9, 7, 5], recent: [play(7), play(2), play(9)] })
})

it('ジョーカーを使った回は、直近の記録にだけ載る', () => {
  expect(addPlay(after(play(5)), play(9, true))).toEqual({
    records: { best: [5], recent: [play(9, true), play(5)] },
    rank: -1,
  })
})

it('最高記録の何番目に入ったかがわかり、同じ点なら前からある記録が上になる', () => {
  const records = after(play(9), play(7), play(5))
  expect([10, 9, 8, 5, 1].map((score) => addPlay(records, play(score)).rank)).toEqual([0, 1, 1, -1, -1])
})

it('保存した記録を読み、なかったり壊れていたりしたところは捨てる', () => {
  const records = after(play(9), play(7, true))
  expect(parseRecords(JSON.stringify(records))).toEqual(records)
  for (const saved of [null, '', '{', 'null', '3', '{}', '{"best":1,"recent":[]}']) expect(parseRecords(saved)).toBeNull()
  const broken = { best: [3, -1, 'a', 8, 1.5, null, 0], recent: [null, { score: 4 }, { score: 1.5, joker: true }, play(6)] }
  expect(parseRecords(JSON.stringify(broken))).toEqual({ best: [8, 3], recent: [play(6)] })
})

it('時間や手数は、小さいほど上になる', () => {
  const records = { best: [30, 50], recent: [] }
  expect([20, 30, 60].map((score) => addPlay(records, play(score), true).rank)).toEqual([0, 1, 2])
  expect(addPlay(records, play(40), true).records.best).toEqual([30, 40, 50])
  expect(parseRecords('{"best":[50,30],"recent":[]}', true)?.best).toEqual([30, 50])
})

it('0以下の記録は、直近の記録にだけ載る。時間や手数の0は、最高記録にも載る', () => {
  for (const score of [0, -4]) expect(addPlay(EMPTY, play(score)).records).toEqual({ best: [], recent: [play(score)] })
  expect(addPlay(EMPTY, play(0), true).records.best).toEqual([0])
})

it('別に残してある最高記録は、どれよりもよいときだけ加わり、二重に並ばない', () => {
  const key = 'test-records-easy'
  expect(loadRecords({ key, oldBest: 8 })).toEqual({ best: [8], recent: [] })
  expect(recordPlay({ key, oldBest: 8 }, play(5))).toEqual({ records: { best: [8, 5], recent: [play(5)] }, rank: 1 })
  expect(loadRecords({ key, oldBest: 8 }).best).toEqual([8, 5])
  expect(loadRecords({ key, oldBest: 7 }).best).toEqual([8, 5])
  // 途中で閉じた回の分
  expect(loadRecords({ key, oldBest: 9 }).best).toEqual([9, 8, 5])
  // 終わる前に、今回の記録を oldBest にも残していたとき
  expect(recordPlay({ key, oldBest: 12 }, play(12))).toMatchObject({ records: { best: [12, 8, 5] }, rank: 0 })
  // ほかの難しさには混ざらない
  expect(loadRecords({ key: 'test-records-hard', oldBest: 0 })).toEqual(EMPTY)
  expect(loadRecords({ key: 'test-records-time', lowerIsBetter: true, oldBest: 900 }).best).toEqual([900])
})
