import { expect, it } from 'vitest'
import { addPlay, loadRanked, loadRecords, parseRecords, rankOfLast, recordPlay, toEntry } from './records.ts'
import type { Records } from './records.ts'

const EMPTY: Records = { best: [], recent: [] }
const after = (...scores: number[]) => scores.reduce((records, score) => addPlay(records, score).records, EMPTY)

it('最高記録は高い順、直近の記録は新しい順に、3つずつ残る', () => {
  expect(after(5, 9, 2, 7)).toEqual({ best: [9, 7, 5], recent: [7, 2, 9] })
})

it('最高記録の何番目に入ったかがわかり、同じ点なら前からある記録が上になる', () => {
  const records = after(9, 7, 5)
  expect([10, 9, 8, 5, 1].map((score) => addPlay(records, score).rank)).toEqual([0, 1, 1, -1, -1])
})

it('開き直しても、いちばん新しい回が何位かがわかる', () => {
  expect([after(), after(5, 9), after(5, 9, 7), after(9, 7, 5, 9), after(9, 7, 5, 1)].map(rankOfLast)).toEqual([-1, 0, 1, 1, -1])
})

it('保存した記録を読み、なかったり壊れていたりしたところは捨てる', () => {
  const records = after(9, 7)
  expect(parseRecords(JSON.stringify(records))).toEqual(records)
  for (const saved of [null, '', '{', 'null', '3', '{}', '{"best":1,"recent":[]}']) expect(parseRecords(saved)).toBeNull()
  const broken = { best: [3, -1, 'a', 8, 1.5, null, 0], recent: [null, 4.5, {}, '3', 6] }
  expect(parseRecords(JSON.stringify(broken))).toEqual({ best: [8, 3], recent: [6] })
})

it('時間や手数は、小さいほど上になる', () => {
  const records = { best: [30, 50], recent: [] }
  expect([20, 30, 60].map((score) => addPlay(records, score, true).rank)).toEqual([0, 1, 2])
  expect(addPlay(records, 40, true).records.best).toEqual([30, 40, 50])
  expect(parseRecords('{"best":[50,30],"recent":[]}', true)?.best).toEqual([30, 50])
})

it('0以下の記録は、直近の記録にだけ載る。時間や手数の0は、最高記録にも載る', () => {
  for (const score of [0, -4]) expect(addPlay(EMPTY, score).records).toEqual({ best: [], recent: [score] })
  expect(addPlay(EMPTY, 0, true).records.best).toEqual([0])
})

it('別に残してある最高記録は、どれよりもよいときだけ加わり、二重に並ばない', () => {
  const key = 'test-records-easy'
  expect(loadRecords({ key, oldBest: 8 })).toEqual({ best: [8], recent: [] })
  expect(recordPlay({ key, oldBest: 8 }, 5)).toEqual({ records: { best: [8, 5], recent: [5] }, rank: 1 })
  expect(loadRecords({ key, oldBest: 8 }).best).toEqual([8, 5])
  expect(loadRecords({ key, oldBest: 7 }).best).toEqual([8, 5])
  // 途中で閉じた回の分
  expect(loadRecords({ key, oldBest: 9 }).best).toEqual([9, 8, 5])
  // 終わる前に、今回の記録を oldBest にも残していたとき
  expect(recordPlay({ key, oldBest: 12 }, 12)).toMatchObject({ records: { best: [12, 8, 5] }, rank: 0 })
  // ほかの難しさには混ざらない
  expect(loadRecords({ key: 'test-records-hard', oldBest: 0 })).toEqual(EMPTY)
  expect(loadRecords({ key: 'test-records-time', lowerIsBetter: true, oldBest: 900 }).best).toEqual([900])
})

it('最高記録に載せない回は、どれだけよくても、直近の記録にだけ載る', () => {
  const book = { key: 'test-records-joker', lowerIsBetter: true, oldBest: 30 }
  expect(recordPlay(book, 20, { onlyRecent: true })).toEqual({ records: { best: [30], recent: [20] }, rank: -1 })
  expect(recordPlay(book, 30, { onlyRecent: true }).records).toEqual({ best: [30], recent: [30, 20] })
  expect(loadRecords(book)).toEqual({ best: [30], recent: [30, 20] })
})

it('はじめのころの形で残した直近の記録も読む', () => {
  const saved = { best: [9], recent: [{ score: 12, joker: true }, { score: 9, joker: false }] }
  expect(parseRecords(JSON.stringify(saved))).toEqual({ best: [9], recent: [12, 9] })
})

it('戻した回数を残し、同じ得点の最高記録は、戻した回数が少ないほうだけになる', () => {
  const book = { key: 'test-records-undo' }
  recordPlay(book, 500, { undos: 1 })
  expect(recordPlay(book, 900, { undos: 4 }).rank).toBe(0)
  expect(recordPlay(book, 900, { undos: 5 })).toMatchObject({ rank: -1, records: { best: [toEntry(900, 4), toEntry(500, 1)] } })
  expect(recordPlay(book, 900, { undos: 2 })).toMatchObject({ rank: 0, records: { best: [toEntry(900, 2), toEntry(500, 1)] } })
  // 戻していない回は、これまでと同じ、数だけの形で残る
  expect(recordPlay(book, 500, { undos: 0 })).toEqual({
    rank: 1,
    records: { best: [toEntry(900, 2), 500], recent: [500, toEntry(900, 2), toEntry(900, 5)] },
  })
  expect(loadRecords(book).best).toEqual([toEntry(900, 2), 500])
  // 0以下は、戻した回数と一緒に、直近の記録にだけ載る
  expect(recordPlay(book, -4, { undos: 3 }).records).toMatchObject({ best: [{}, 500], recent: [toEntry(-4, 3), 500, {}] })
})

it('前から残してある最高記録は、戻していない回として比べる', () => {
  const book = { key: 'test-records-undo-old', oldBest: 900 }
  expect(recordPlay(book, 900, { undos: 2 })).toMatchObject({ rank: -1, records: { best: [900], recent: [toEntry(900, 2)] } })
})

it('終わったまま確定していない回は、見せるときだけ加わる', () => {
  const book = { key: 'test-records-pending' }
  recordPlay(book, 500, { undos: 0 })
  expect(loadRecords({ ...book, pending: toEntry(700, 2) })).toEqual({ best: [toEntry(700, 2), 500], recent: [toEntry(700, 2), 500] })
  expect(loadRecords(book)).toEqual({ best: [500], recent: [500] })
  expect([700, 400, toEntry(500, 1), null].map((pending) => loadRanked({ ...book, pending }).rank)).toEqual([0, 1, -1, -1])
  recordPlay({ ...book, pending: toEntry(700, 2) }, 700, { undos: 2 })
  expect(loadRecords(book)).toEqual({ best: [toEntry(700, 2), 500], recent: [toEntry(700, 2), 500] })
})

it('保存した戻した回数を読み、壊れていたら0回として読む', () => {
  const saved = { best: [800, { score: 900, undos: 2 }, { score: 900, undos: 1 }], recent: [{ score: 7, undos: 'a' }, { undos: 1 }] }
  expect(parseRecords(JSON.stringify(saved))).toEqual({ best: [toEntry(900, 1), toEntry(900, 2), 800], recent: [7] })
})
