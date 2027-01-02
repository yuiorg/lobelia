import { dateKey } from './date.ts'
import { load, save } from './storage.ts'

/**
 * 1回ぶんの記録。undos は「1手戻す」で戻した回数で、なければ戻していない。date は遊んだ日で、「2027-01-02」の形。
 * 日付を残すようになる前の記録には date がなく、数だけのものもある。
 */
export type Entry = number | { score: number; undos?: number; date?: string }

/** best はよい順、recent は新しい順。どちらも RECORD_COUNT 個まで。 */
export type Records = { best: readonly Entry[]; recent: readonly Entry[] }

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
  /** 終わったあとも戻して続けられるゲームで、終わったまま、まだ recordPlay を呼んでいない回。見せるときだけ加える。 */
  pending?: Entry | null
}

export const RECORD_COUNT = 3

const isScore = (value: unknown): value is number => Number.isSafeInteger(value)
export const scoreOf = (entry: Entry) => (typeof entry === 'number' ? entry : entry.score)
export const undosOf = (entry: Entry) => (typeof entry === 'number' ? 0 : (entry.undos ?? 0))
export const dateOf = (entry: Entry) => (typeof entry === 'number' ? undefined : entry.date)
export const toEntry = (score: number, undos: number, date?: string | null): Entry =>
  undos > 0 || date ? { score, ...(undos > 0 && { undos }), ...(date && { date }) } : score

/** 保存した値が「2027-01-02」の形の日付か。 */
export const isDateKey = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value)

/** 保存した1回ぶんを読む。壊れている戻した回数や日付は、ないものとして読む。 */
function parseEntry(saved: unknown): Entry | null {
  if (isScore(saved)) return saved
  const { score, undos, date } = (saved ?? {}) as { score?: unknown; undos?: unknown; date?: unknown }
  return isScore(score) ? toEntry(score, isScore(undos) ? undos : 0, isDateKey(date) ? date : null) : null
}
const parseEntries = (saved: unknown[]) => saved.map(parseEntry).filter((entry) => entry !== null)

/** 大きいほどよい記録では、0以下は最高記録に載せない。 */
const isBest = (entry: Entry, lowerIsBetter: boolean) => lowerIsBetter || scoreOf(entry) > 0

/** よい順に並べる。同じ記録なら、戻した回数が少ないほうを上にする。 */
const compare = (a: Entry, b: Entry, lowerIsBetter: boolean) =>
  (lowerIsBetter ? scoreOf(a) - scoreOf(b) : scoreOf(b) - scoreOf(a)) || undosOf(a) - undosOf(b)

/** 保存した文字列を記録に戻す。なかったら null。壊れていたら、読めるところだけにする。 */
export function parseRecords(saved: string | null, lowerIsBetter = false): Records | null {
  try {
    const { best, recent } = JSON.parse(saved ?? '')
    return {
      best: parseEntries(best)
        .filter((entry) => isBest(entry, lowerIsBetter))
        .sort((a, b) => compare(a, b, lowerIsBetter))
        .slice(0, RECORD_COUNT),
      recent: parseEntries(recent).slice(0, RECORD_COUNT),
    }
  } catch {
    return null
  }
}

/**
 * 1回ぶんの記録を足す。
 * rank は最高記録の何番目に入ったか（0 が1位）。入らなければ -1。同じ記録なら、前からあるほうを上にする。
 * onePerScore は、最高記録に同じ得点を並べず、戻した回数が少ないほうだけを残すとき。
 */
export function addPlay(
  { best, recent }: Records,
  entry: Entry,
  lowerIsBetter = false,
  onePerScore = false,
): { records: Records; rank: number } {
  const same = onePerScore ? best.find((other) => scoreOf(other) === scoreOf(entry)) : undefined
  const beaten = same !== undefined && undosOf(same) <= undosOf(entry)
  const others = beaten ? best : best.filter((other) => !onePerScore || scoreOf(other) !== scoreOf(entry))
  const place = others.filter((other) => compare(other, entry, lowerIsBetter) <= 0).length
  const rank = beaten || !isBest(entry, lowerIsBetter) || place >= RECORD_COUNT ? -1 : place
  return {
    records: {
      best: rank < 0 ? best : [...others.slice(0, rank), entry, ...others.slice(rank)].slice(0, RECORD_COUNT),
      recent: [entry, ...recent].slice(0, RECORD_COUNT),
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
  const better = best.length === 0 || (lowerIsBetter ? oldBest < scoreOf(best[0]) : oldBest > scoreOf(best[0]))
  return { best: better ? [oldBest, ...best].slice(0, RECORD_COUNT) : best, recent }
}

const readWithOldBest = (book: RecordBook) => withOldBest(read(book), book)

/** 見せるための記録。 */
export const loadRecords = (book: RecordBook): Records => loadRanked(book).records

/** 見せるための記録と、pending が最高記録の何番目に入るか。入らないときと、pending がないときは -1。 */
export function loadRanked(book: RecordBook): { records: Records; rank: number } {
  const records = readWithOldBest(book)
  // pending を使うのは、戻せるゲームだけ
  return book.pending == null ? { records, rank: -1 } : addPlay(records, book.pending, book.lowerIsBetter, true)
}

/**
 * いちばん新しい回が、最高記録の何番目か。入っていなければ -1。終わったあとに開き直して、recordPlay の rank が残っていないときに使う。
 * 同じ日に出した3位と同じ記録で入れなかった回だけは見分けられず、3位とみなす。
 */
export function rankOfLast({ best, recent: [last] }: Records): number {
  if (last === undefined) return -1
  const isLast = (entry: Entry) =>
    scoreOf(entry) === scoreOf(last) && undosOf(entry) === undosOf(last) && dateOf(entry) === dateOf(last)
  return best.findLastIndex(isLast)
}

type PlayOptions = {
  /** ジョーカーを使った回のように、最高記録に載せないとき。 */
  onlyRecent?: boolean
  /** 「1手戻す」があるゲームで、戻した回数。渡すと、同じ得点の最高記録は、戻した回数が少ないほうだけを残す。 */
  undos?: number
  /** 遊んだ日。渡さなければ今日。終わった日がわからなければ null。 */
  date?: string | null
}

/** 終わったときに1回だけ呼ぶ。別のタブで増えた記録を消さないように、読み直してから足す。 */
export function recordPlay(
  book: RecordBook,
  score: number,
  { onlyRecent = false, undos, date = dateKey(new Date()) }: PlayOptions = {},
): { records: Records; rank: number } {
  // oldBest が今回の記録そのものなら、二重に並べない
  const before = book.oldBest === score && undos === undefined && !onlyRecent ? read(book) : readWithOldBest(book)
  const played = addPlay(before, toEntry(score, undos ?? 0, date), book.lowerIsBetter, undos !== undefined)
  const added = onlyRecent ? { records: { ...played.records, best: before.best }, rank: -1 } : played
  const text = JSON.stringify(added.records)
  unsaved.set(book.key, text)
  save(book.key, text)
  return added
}
