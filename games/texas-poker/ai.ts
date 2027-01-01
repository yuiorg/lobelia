import type { Card } from '../../src/cards.ts'
import { BLINDS, CHIP, inHand, optionsOf, potOf } from './game.ts'
import type { Game, Options } from './game.ts'
import { strengthOf } from './hands.ts'

/** 相手が判断に使ってよいこと。ほかの人の伏せ札と山札は、ここに入れない。 */
export type View = Options & {
  cards: readonly Card[]
  board: readonly Card[]
  pot: number
  /** 今の周で、残るために出す数と、上げた回数。 */
  bet: number
  raises: number
  /** まだ降りていない、ほかの人の数。 */
  rivals: number
}

/** 番が来た人から見えること。 */
export function viewOf(game: Game): View {
  const { players, turn, board, bet, raises } = game
  return {
    ...optionsOf(game),
    cards: players[turn].cards,
    board,
    pot: potOf(game),
    bet,
    raises,
    rivals: players.filter((player, seat) => seat !== turn && inHand(player)).length,
  }
}

export type Character = {
  /** 大きいほど、たくさん出されたときに降りやすい。 */
  careful: number
  /** 参加料だけで見られるときに降りる境目。1 が平均の強さの手。 */
  joinAt: number
  /** 強いときに上げる割合。 */
  bold: number
  /** 弱いのに上げる割合。 */
  bluff: number
}

/** 席の順。最初はあなたなので、使わない。 */
export const CHARACTERS: readonly (Character | null)[] = [
  null,
  { careful: 0.16, joinAt: 0.95, bold: 0.6, bluff: 0.02 },
  { careful: 0.1, joinAt: 0.8, bold: 0.65, bluff: 0.06 },
  { careful: 0.07, joinAt: 0.7, bold: 0.85, bluff: 0.14 },
]

const SAMPLES = 250

/** 見えないカードを何度も配ってみて、勝てる割合を見積もる。引き分けは、分け合う人数で割る。 */
export function winRate({ cards, board, rivals }: Pick<View, 'cards' | 'board' | 'rivals'>, random: () => number, samples = SAMPLES): number {
  const unseen = Array.from({ length: 52 }, (_, card) => card).filter((card) => !cards.includes(card) && !board.includes(card))
  const missing = 5 - board.length
  let won = 0
  for (let i = 0; i < samples; i++) {
    for (let j = 0; j < missing + rivals * 2; j++) {
      const k = j + Math.floor(random() * (unseen.length - j))
      ;[unseen[j], unseen[k]] = [unseen[k], unseen[j]]
    }
    const table = [...board, ...unseen.slice(0, missing)]
    const mine = strengthOf([...cards, ...table])
    let ties = 1
    for (let rival = 0; rival < rivals && ties > 0; rival++) {
      const at = missing + rival * 2
      const theirs = strengthOf([unseen[at], unseen[at + 1], ...table])
      if (theirs > mine) ties = 0
      else if (theirs === mine) ties++
    }
    if (ties > 0) won += 1 / ties
  }
  return won / samples
}

export type Decision = { move: 'fold' | 'call' } | { move: 'raise'; to: number }

const between = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

export function decide(view: View, { careful, joinAt, bold, bluff }: Character, random: () => number): Decision {
  const { call, raise, pot, bet, raises, rivals, board } = view
  const rate = winRate(view, random)
  /** 平均の手とくらべた強さ。 */
  const edge = rate * (rivals + 1)
  /** 出す数にくらべて、勝てる割合がこれより低いと損になる。 */
  const price = call / (pot + call)
  const needed = price + careful * Math.min(2, call / pot)
  const strong = edge > 1.35 + raises * 0.25 && rate > needed + 0.08

  if (raise && raises < 3 && (strong ? random() < bold : raises === 0 && random() < bluff)) {
    const size = (pot + call) * (0.4 + random() * 0.5)
    const to = between(Math.round((bet + size) / CHIP) * CHIP, raise.min, raise.max)
    // 手持ちのほとんどを出すのは、とても強いときだけ
    if (to < raise.max * 0.6) return { move: 'raise', to }
    if (strong && rate > 0.72) return { move: 'raise', to: raise.max }
  }
  if (call === 0) return { move: 'call' }
  const cheap = board.length === 0 && bet === BLINDS[1]
  return { move: (cheap ? edge > joinAt : rate > needed) ? 'call' : 'fold' }
}
