import { nextKana, typeKana } from './flick.ts'
import { isDone, restKeys, startTyping, typeKey } from './romaji.ts'
import type { Typing } from './romaji.ts'
import type { Word } from './words.ts'

export const LIMIT_MS = 60_000
/** かな1文字の点。1回もまちがえずに打ち切ったお題は、BONUS 倍になる。 */
export const POINT = 10
export const BONUS = 2

/** 打ち方。flick は、スマホのかなのフリック入力。 */
export type Method = 'romaji' | 'flick'

const METHODS: Record<Method, { type: (typing: Typing, input: string) => Typing | null; next: (typing: Typing) => string }> = {
  romaji: { type: typeKey, next: (typing) => restKeys(typing)[0] },
  flick: { type: typeKana, next: nextKana },
}

export type Game = {
  method: Method
  /** 出す順に並べたお題。最後まで打ったら、はじめに戻る。 */
  words: readonly Word[]
  index: number
  typing: Typing
  remaining: number
  score: number
  cleared: number
  keys: number
  misses: number
  /** 今のお題で、まだまちがえていないか。 */
  clean: boolean
  /** 打つはずだったキーごとの、まちがえた回数。 */
  missed: Readonly<Record<string, number>>
}

export function createGame(words: readonly Word[], random: () => number, method: Method = 'romaji'): Game {
  const order = shuffle(words, random)
  return {
    method,
    words: order,
    index: 0,
    typing: startTyping(order[0].kana),
    remaining: LIMIT_MS,
    score: 0,
    cleared: 0,
    keys: 0,
    misses: 0,
    clean: true,
    missed: {},
  }
}

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const order = [...items]
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  return order
}

export const wordOf = ({ words, index }: Game) => words[index]
export const isOver = ({ remaining }: Game) => remaining === 0
export const nextKey = ({ method, typing }: Game) => METHODS[method].next(typing)

export function tick(game: Game, elapsed: number): Game {
  return { ...game, remaining: Math.max(0, game.remaining - elapsed) }
}

/** gained は、お題を打ち切ったときに増えた点。 */
export type Press = { game: Game; result: 'hit' | 'miss' } | { game: Game; result: 'clear'; gained: number; clean: boolean }

export function press(game: Game, key: string): Press {
  if (isOver(game)) return { game, result: 'miss' }
  const typing = METHODS[game.method].type(game.typing, key)
  if (!typing) {
    const expected = nextKey(game)
    const missed = { ...game.missed, [expected]: (game.missed[expected] ?? 0) + 1 }
    return { game: { ...game, misses: game.misses + 1, clean: false, missed }, result: 'miss' }
  }
  const keys = game.keys + 1
  if (!isDone(typing)) return { game: { ...game, typing, keys }, result: 'hit' }
  const gained = typing.kana.length * POINT * (game.clean ? BONUS : 1)
  const index = (game.index + 1) % game.words.length
  return {
    game: {
      ...game,
      index,
      typing: startTyping(game.words[index].kana),
      score: game.score + gained,
      cleared: game.cleared + 1,
      keys,
      clean: true,
    },
    result: 'clear',
    gained,
    clean: game.clean,
  }
}

/** 終わったときに見せる数。weak は、まちがえた回数が多い順に3つまでのキー。 */
export function summarize({ keys, misses, missed }: Game) {
  const total = keys + misses
  return {
    perSecond: (keys / (LIMIT_MS / 1000)).toFixed(1),
    // 1回でもまちがえたら、100% とは出さない
    accuracy: total === 0 ? 0 : Math.floor((keys / total) * 100),
    weak: Object.entries(missed)
      .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
      .slice(0, 3)
      .map(([key]) => key),
  }
}
