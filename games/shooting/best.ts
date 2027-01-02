import { parseBest } from '../../src/best.ts'
import { RECORD_COUNT, loadRecords, scoreOf } from '../../src/records.ts'
import type { Records } from '../../src/records.ts'
import { load, save } from '../../src/storage.ts'

export const BEST_KEY = 'shooting-best'
export const RECORDS_KEY = 'shooting-records'

/** 難しさを選べたころの記録の名前。最後に選んでいた難しさは、shooting-difficulty に残っている。 */
const OLD_DIFFICULTIES = ['easy', 'normal', 'hard']

/**
 * 難しさごとに分かれていた記録を、1つにまとめて引き継ぐ。もう引き継いでいれば、何もしない。
 * 最高記録は、全部の難しさの中からよい順に選ぶ。直近の記録は、遊んだ時刻が残っていないので、最後に選んでいた難しさのものにする。
 * 前の記録は消さない。
 */
export function inheritRecords() {
  if (load(RECORDS_KEY) !== null || load(BEST_KEY) !== null) return
  const old = (difficulty: string): Records =>
    loadRecords({ key: `shooting-records-${difficulty}`, oldBest: parseBest(load(`shooting-best-${difficulty}`)) })
  const best = OLD_DIFFICULTIES.flatMap((difficulty) => old(difficulty).best)
    .sort((a, b) => scoreOf(b) - scoreOf(a))
    .slice(0, RECORD_COUNT)
  const { recent } = old(load('shooting-difficulty') ?? 'normal')
  if (best.length === 0 && recent.length === 0) return
  save(RECORDS_KEY, JSON.stringify({ best, recent }))
  if (best.length > 0) save(BEST_KEY, String(scoreOf(best[0])))
}
