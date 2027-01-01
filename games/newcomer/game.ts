import { BODIES, COLORS, EYES, HATS, newFace } from './faces.ts'
import type { Face } from './faces.ts'

/** 最初に並んでいる人数。 */
export const START = 3
/** 一度に並ぶ人数の上限。これを超えると、何人かが見えないところで休む。 */
export const MAX_SHOWN = 20
/** これだけ見つけたら、全員そろって終わり。 */
export const GOAL = 100
/** 1回のゲームで使えるジョーカーの数。 */
export const JOKERS = 3
/** ジョーカーを使ったあとに残る人数。 */
export const JOKER_LEFT = 3

/**
 * ready: 最初の顔ぶれを覚えている、choosing: 新入りを探している、
 * found: 当てたところ、over: まちがえて終わった、cleared: 全員見つけた
 */
export type Phase = 'ready' | 'choosing' | 'found' | 'over' | 'cleared'

export type Game = {
  phase: Phase
  /** 今までに来た順。いちばん後ろが、いちばん新しい新入り。 */
  seen: readonly Face[]
  /** 並んでいる順に、seen の番号。 */
  shown: readonly number[]
  /** ジョーカーで外れとわかった子の、seen の番号。 */
  ruledOut: readonly number[]
  /** まちがえて選んだ子の、seen の番号。 */
  wrong: number | null
  jokers: number
}

export const newcomerOf = ({ seen }: Game) => seen.length - 1

/** 見つけた新入りの数。これが得点になる。 */
export const scoreOf = ({ phase, seen }: Game) => seen.length - START - (phase === 'choosing' || phase === 'over' ? 1 : 0)

export const usedJoker = ({ jokers }: Game) => jokers < JOKERS

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

export function createGame(random: () => number): Game {
  const seen: Face[] = []
  while (seen.length < START) seen.push(newFace(seen, null, random))
  return { phase: 'ready', seen, shown: seen.map((_, i) => i), ruledOut: [], wrong: null, jokers: JOKERS }
}

/** 進むほど、誰かとそっくりな子が来やすくなる。 */
export function lookalikeFor(score: number, random: () => number): number | null {
  if (score < 6) return null
  if (score < 15) return random() < 0.5 ? 2 : null
  return random() < Math.min(0.9, score / 40) ? 1 : 2
}

/** 新入りが1人来て、全員の場所が入れ替わる。 */
export function next(game: Game, random: () => number): Game {
  if (game.phase !== 'ready' && game.phase !== 'found') return game
  const seen = [...game.seen, newFace(game.seen, lookalikeFor(scoreOf(game), random), random)]
  const old = shuffle(game.seen.map((_, i) => i), random).slice(0, MAX_SHOWN - 1)
  return { ...game, phase: 'choosing', seen, shown: shuffle([...old, seen.length - 1], random), ruledOut: [] }
}

export function choose(game: Game, index: number): Game {
  if (game.phase !== 'choosing' || !game.shown.includes(index) || game.ruledOut.includes(index)) return game
  if (index !== newcomerOf(game)) return { ...game, phase: 'over', wrong: index }
  return { ...game, phase: game.seen.length - START >= GOAL ? 'cleared' : 'found' }
}

/** 1人につき1回だけ使える。残りが少ないときは、絞る意味がないので使えない。 */
export const canUseJoker = ({ phase, jokers, ruledOut, shown }: Game) =>
  phase === 'choosing' && jokers > 0 && ruledOut.length === 0 && shown.length > JOKER_LEFT

/** 新入りと、ほかの2人だけを残す。 */
export function useJoker(game: Game, random: () => number): Game {
  if (!canUseJoker(game)) return game
  const others = game.shown.filter((index) => index !== newcomerOf(game))
  return { ...game, jokers: game.jokers - 1, ruledOut: shuffle(others, random).slice(JOKER_LEFT - 1) }
}

// ---- 続きから遊ぶための保存 ----

/** 当てた直後に閉じたら、次に開いたときにその次から始まる。 */
export const formatGame = (game: Game) => JSON.stringify(game)

const isIndex = (value: unknown, length: number): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) < length

const isFace = (face: Face) =>
  isIndex(face.body, BODIES.length) && isIndex(face.eyes, EYES.length) && isIndex(face.hat, HATS.length) && isIndex(face.color, COLORS.length)

/** 保存した文字列を、遊んでいる途中のゲームに戻す。なかったり、壊れていたり、終わっていたりしたら null。 */
export function parseGame(saved: string | null): Game | null {
  try {
    const { phase, seen, shown, ruledOut, jokers } = JSON.parse(saved ?? '') as Game
    if (phase !== 'choosing' && phase !== 'found') return null
    if (!seen.every(isFace) || seen.length <= START || seen.length > START + GOAL) return null
    const inSeen = (list: readonly number[]) => list.every((index) => isIndex(index, seen.length)) && new Set(list).size === list.length
    if (!inSeen(shown) || shown.length > MAX_SHOWN || !shown.includes(seen.length - 1)) return null
    if (!inSeen(ruledOut) || ruledOut.includes(seen.length - 1)) return null
    if (!isIndex(jokers, JOKERS + 1)) return null
    return { phase, seen, shown, ruledOut, wrong: null, jokers }
  } catch {
    return null
  }
}
