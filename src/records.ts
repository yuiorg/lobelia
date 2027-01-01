import { load, save } from './storage.ts'

/** best はよい順、recent は新しい順。どちらも RECORD_COUNT 個まで。 */
export type Records = { best: readonly number[]; recent: readonly number[] }

/** 記録の置き場所。難しさなどで分ける記録は、それぞれ別の key にする。 */
export type RecordBook = {
  /** 「flash-records-easy」のように、<ゲーム名>-records-<難しさ> にする。 */
  key: string
  /** 時間や手数のように、小さいほどよい記録か。 */
  lowerIsBetter?: boolean
  /**
   * 最高記録を1つだけ別に残しているゲームで、その値。どの最高記録よりもよければ、1位に加える。
   * 遊んでいる途中で閉じて、recordPlay を呼べなかった回の分も、これで残る。
   */
  oldBest?: number | null
}

export const RECORD_COUNT = 3

const isScore = (value: unknown): value is number => Number.isSafeInteger(value)
/** 大きいほどよい記録では、0以下は最高記録に載せない。 */
const isBest = (score: number, lowerIsBetter: boolean) => lowerIsBetter || score > 0

/** 保存した文字列を記録に戻す。なかったら null。壊れていたら、読めるところだけにする。 */
export function parseRecords(saved: string | null, lowerIsBetter = false): Records | null {
  try {
    const { best, recent } = JSON.parse(saved ?? '')
    return {
      best: best
        .filter((score: unknown) => isScore(score) && isBest(score, lowerIsBetter))
        .sort((a: number, b: number) => (lowerIsBetter ? a - b : b - a))
        .slice(0, RECORD_COUNT),
      recent: recent
        // はじめのころは { score: 12 } の形で残していた
        .map((score: unknown) => (typeof score === 'object' ? (score as { score?: unknown } | null)?.score : score))
        .filter(isScore)
        .slice(0, RECORD_COUNT),
    }
  } catch {
    return null
  }
}

/**
 * 1回ぶんの記録を足す。
 * rank は最高記録の何番目に入ったか（0 が1位）。入らなければ -1。同じ記録なら、前からあるほうを上にする。
 */
export function addPlay({ best, recent }: Records, score: number, lowerIsBetter = false): { records: Records; rank: number } {
  const place = best.filter((other) => (lowerIsBetter ? other <= score : other >= score)).length
  const rank = !isBest(score, lowerIsBetter) || place >= RECORD_COUNT ? -1 : place
  return {
    records: {
      best: rank < 0 ? best : [...best.slice(0, rank), score, ...best.slice(rank)].slice(0, RECORD_COUNT),
      recent: [score, ...recent].slice(0, RECORD_COUNT),
    },
    rank,
  }
}

/** 保存が禁止されているブラウザでも、開いている間は記録を残す。 */
const unsaved = new Map<string, string>()

const read = ({ key, lowerIsBetter }: RecordBook): Records =>
  parseRecords(load(key) ?? unsaved.get(key) ?? null, lowerIsBetter) ?? { best: [], recent: [] }

/** 別に残してある最高記録が、どれよりもよければ加える。 */
function withOldBest({ best, recent }: Records, { lowerIsBetter = false, oldBest }: RecordBook): Records {
  if (!isScore(oldBest) || !isBest(oldBest, lowerIsBetter)) return { best, recent }
  const better = best.length === 0 || (lowerIsBetter ? oldBest < best[0] : oldBest > best[0])
  return { best: better ? [oldBest, ...best].slice(0, RECORD_COUNT) : best, recent }
}

export const loadRecords = (book: RecordBook): Records => withOldBest(read(book), book)

/**
 * 終わったときに1回だけ呼ぶ。別のタブで増えた記録を消さないように、読み直してから足す。
 * onlyRecent は、ジョーカーを使った回のように、最高記録に載せないとき。
 */
export function recordPlay(book: RecordBook, score: number, { onlyRecent = false } = {}): { records: Records; rank: number } {
  // oldBest が今回の記録そのものなら、二重に並べない
  const before = book.oldBest === score && !onlyRecent ? read(book) : loadRecords(book)
  const played = addPlay(before, score, book.lowerIsBetter)
  const added = onlyRecent ? { records: { ...played.records, best: before.best }, rank: -1 } : played
  const text = JSON.stringify(added.records)
  unsaved.set(book.key, text)
  save(book.key, text)
  return added
}
