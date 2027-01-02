import { LEVELS } from '../games/warehouse/levels.ts'
import { dateKey } from './date.ts'
import type { Played } from './played.ts'
import { dateOf, loadRecords, scoreOf } from './records.ts'
import { formatTime } from './time.ts'

/** 記録を残すゲームの、記録の言い方と分け方。 */
type Scoring = {
  say: (score: number) => string
  lowerIsBetter?: boolean
  /** 難しさなどで分けているゲームの、key の終わりと名前。分けないゲームでは省く。 */
  groups?: readonly (readonly [suffix: string, name: string])[]
}

const points = (score: number) => `${score}点`
const EASY_TO_HARD = [['easy', 'やさしい'], ['normal', 'ふつう'], ['hard', 'むずかしい']] as const

/** 記録を残すゲームは、ここに足す。key と、大きいほどよいかは、ゲームの main.ts の RecordBook に合わせる。 */
export const SCORINGS: Readonly<Record<string, Scoring>> = {
  breakout: { say: points },
  minesweeper: {
    say: (time) => formatTime(time, 1),
    lowerIsBetter: true,
    groups: [['beginner', '初級'], ['intermediate', '中級'], ['expert', '上級']],
  },
  'number-puzzle': { say: points, groups: ['3', '4', '5'].map((size) => [size, `${size}×${size}`]) },
  solitaire: { say: (time) => formatTime(time), lowerIsBetter: true, groups: [['1', '1枚めくり'], ['3', '3枚めくり']] },
  // 同じ日に何面もクリアしたら、先の面から出す
  warehouse: { say: (moves) => `${moves}手`, lowerIsBetter: true, groups: LEVELS.map(({ id }, i) => [String(id), `${i + 1}面`] as const).reverse() },
  reversi: { say: (difference) => `${difference}個差で勝ち`, groups: [['easy', 'やさしい'], ['normal', 'ふつう'], ['hard', 'つよい']] },
  shooting: { say: points },
  typing: {
    say: points,
    groups: [
      ...EASY_TO_HARD.map(([level, name]) => [`flick-${level}`, `フリック ${name}`] as const),
      ...EASY_TO_HARD.map(([level, name]) => [level, `QWERTY ${name}`] as const),
    ],
  },
  'flash-math': { say: (count) => `${count}問`, groups: EASY_TO_HARD },
  newcomer: { say: (count) => `${count}人` },
  sugoroku: { say: (turns) => `${turns}回でゴール`, lowerIsBetter: true },
  amidakuji: { say: (count) => `連続${count}回` },
  blackjack: { say: (chips) => `チップ${chips}` },
}

const booksOf = (game: string) => {
  const { groups = [], lowerIsBetter } = SCORINGS[game] ?? {}
  const key = `${game}-records`
  if (!SCORINGS[game]) return []
  return groups.length === 0
    ? [{ name: '', book: { key, lowerIsBetter } }]
    : groups.map(([suffix, name]) => ({ name, book: { key: `${key}-${suffix}`, lowerIsBetter } }))
}

/** date は「2027-01-02」の形。 */
export type LastPlay = { game: string; date: string }
/** name は難しさなどで、分けないゲームでは空。 */
export type NewBest = { name: string; score: string; date: string }

/** 新しい順。同じ日なら、あとに遊んだゲームを先にする。 */
const newestFirst = (played: Played) => (a: LastPlay, b: LastPlay) =>
  b.date.localeCompare(a.date) || (played[b.game] ?? 0) - (played[a.game] ?? 0)

/** 最後に遊んだ日の、新しい順。遊んだ時刻を残すようになる前の分は、記録に付いた日付で補う。 */
export function recentPlays(games: readonly string[], played: Played): LastPlay[] {
  return games
    .flatMap((game) => {
      const dates = booksOf(game).flatMap(({ book }) => {
        const { best, recent } = loadRecords(book)
        return [...best, ...recent].map(dateOf).filter((date) => date !== undefined)
      })
      if (played[game] !== undefined) dates.push(dateKey(new Date(played[game])))
      const date = dates.sort().at(-1)
      return date ? [{ game, date }] : []
    })
    .sort(newestFirst(played))
}

/** 1位の記録を、出した日の新しい順に、ゲームごとにまとめる。日付を残すようになる前の記録は、いつのものかわからないので出さない。 */
export function newBests(games: readonly string[], played: Played): (LastPlay & { bests: NewBest[] })[] {
  return games
    .flatMap((game) => {
      const bests = booksOf(game)
        .flatMap(({ name, book }) => {
          const entry = loadRecords(book).best[0]
          const date = entry === undefined ? undefined : dateOf(entry)
          return date ? [{ name, score: SCORINGS[game].say(scoreOf(entry)), date }] : []
        })
        .sort((a, b) => b.date.localeCompare(a.date))
      return bests.length > 0 ? [{ game, date: bests[0].date, bests }] : []
    })
    .sort(newestFirst(played))
}
