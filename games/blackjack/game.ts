import { rankOf, shuffle } from '../../src/cards.ts'
import type { Card } from '../../src/cards.ts'

export const ROUNDS = 10
export const START_CHIPS = 1000
/** 賭けられる額。ほかに、持っているチップを全部賭けられる。 */
export const BETS = [100, 200, 500] as const
/** 相手は、この合計になるまで引く。 */
export const DEALER_STOPS = 17

export type Outcome = 'blackjack' | 'win' | 'draw' | 'lose'

export type Game = {
  /** 何回目か。1 から ROUNDS まで。 */
  round: number
  /** 手元のチップ。賭けている分は含まない。 */
  chips: number
  bet: number
  /** 残りの山。後ろから引く。 */
  deck: readonly Card[]
  you: readonly Card[]
  /** 相手の手。2枚目は、あなたの番が終わるまで裏向きで見せる。 */
  dealer: readonly Card[]
  /** bet: 賭ける額を選ぶ、play: あなたの番、done: 勝ち負けが決まった */
  phase: 'bet' | 'play' | 'done'
  /** 終わった回の結果。古い順。 */
  outcomes: readonly Outcome[]
}

export const createGame = (): Game => ({ round: 1, chips: START_CHIPS, bet: 0, deck: [], you: [], dealer: [], phase: 'bet', outcomes: [] })

/** 手の合計。A は、21をこえない限り1枚だけ 11 と数える。soft は、11 と数えている A があるか。 */
export function totalOf(cards: readonly Card[]): { total: number; soft: boolean } {
  const low = cards.reduce((sum, card) => sum + Math.min(rankOf(card), 10), 0)
  const soft = cards.some((card) => rankOf(card) === 1) && low + 10 <= 21
  return { total: soft ? low + 10 : low, soft }
}

/** 最初の2枚で21。 */
export const isBlackjack = (cards: readonly Card[]) => cards.length === 2 && totalOf(cards).total === 21
export const isBust = (cards: readonly Card[]) => totalOf(cards).total > 21

/** 次の1枚で21をこえることがないか。 */
export function isSafe(cards: readonly Card[]): boolean {
  const { total, soft } = totalOf(cards)
  return soft || total <= 11
}

function outcomeOf(you: readonly Card[], dealer: readonly Card[]): Outcome {
  if (isBust(you)) return 'lose'
  if (isBlackjack(you) || isBlackjack(dealer)) return isBlackjack(you) ? (isBlackjack(dealer) ? 'draw' : 'blackjack') : 'lose'
  const difference = totalOf(you).total - totalOf(dealer).total
  return isBust(dealer) || difference > 0 ? 'win' : difference === 0 ? 'draw' : 'lose'
}

/** 賭けた分も入れて、戻ってくるチップ。ブラックジャックの1.5倍は、10の位に切り上げる。 */
export function payoutOf(outcome: Outcome, bet: number): number {
  if (outcome === 'lose') return 0
  if (outcome === 'draw') return bet
  return bet + (outcome === 'win' ? bet : Math.ceil((bet * 1.5) / 10) * 10)
}

/** 相手に引かせて、勝ち負けを決める。あなたが21をこえたか、どちらかがブラックジャックなら、相手は引かない。 */
function settle(game: Game): Game {
  const deck = [...game.deck]
  const dealer = [...game.dealer]
  if (!isBust(game.you) && !isBlackjack(game.you)) while (totalOf(dealer).total < DEALER_STOPS) dealer.push(deck.pop()!)
  const outcome = outcomeOf(game.you, dealer)
  return { ...game, deck, dealer, phase: 'done', chips: game.chips + payoutOf(outcome, game.bet), outcomes: [...game.outcomes, outcome] }
}

/** 賭けて、2枚ずつ配る。山は毎回、52枚を切り直す。 */
export function deal(game: Game, bet: number, random: () => number): Game {
  if (game.phase !== 'bet' || bet <= 0 || bet > game.chips) return game
  const deck = shuffle(random)
  const [a, b, c, d] = deck.splice(-4).reverse()
  const dealt: Game = { ...game, bet, chips: game.chips - bet, deck, you: [a, c], dealer: [b, d], phase: 'play' }
  return isBlackjack(dealt.you) || isBlackjack(dealt.dealer) ? settle(dealt) : dealt
}

/** 1枚引く。21になったら、自動で止める。 */
export function hit(game: Game): Game {
  if (game.phase !== 'play') return game
  const next = { ...game, you: [...game.you, game.deck.at(-1)!], deck: game.deck.slice(0, -1) }
  return totalOf(next.you).total >= 21 ? settle(next) : next
}

export const stand = (game: Game): Game => (game.phase === 'play' ? settle(game) : game)

export const canDouble = (game: Game) => game.phase === 'play' && game.you.length === 2 && game.chips >= game.bet

/** 賭けを2倍にし、1枚だけ引いて止める。 */
export function double(game: Game): Game {
  if (!canDouble(game)) return game
  const next = hit({ ...game, chips: game.chips - game.bet, bet: game.bet * 2 })
  return next.phase === 'play' ? settle(next) : next
}

/** 全部の回が終わったか、チップがなくなった。 */
export const isOver = (game: Game) => game.phase === 'done' && (game.round === ROUNDS || game.chips === 0)

export const nextRound = (game: Game): Game =>
  game.phase !== 'done' || isOver(game) ? game : { ...game, round: game.round + 1, bet: 0, deck: [], you: [], dealer: [], phase: 'bet' }

export const formatGame = (game: Game) => JSON.stringify(game)

/** 保存した文字列をゲームに戻す。なかったり壊れていたりしたら null。 */
export function parseGame(saved: string | null): Game | null {
  try {
    const { round, chips, bet, deck, you, dealer, phase, outcomes } = JSON.parse(saved ?? '') as Game
    const isAmount = (value: unknown) => Number.isSafeInteger(value) && Number(value) >= 0 && Number(value) % 10 === 0
    const cards = [...deck, ...you, ...dealer]
    const whole = cards.length === 52 && cards.toSorted((a, b) => a - b).every((card, i) => card === i) && you.length >= 2 && dealer.length >= 2
    const valid =
      Number.isInteger(round) &&
      round >= 1 &&
      round <= ROUNDS &&
      isAmount(chips) &&
      isAmount(bet) &&
      (phase === 'bet' ? cards.length === 0 && chips > 0 : (phase === 'play' || phase === 'done') && whole && bet > 0) &&
      outcomes.length === (phase === 'done' ? round : round - 1) &&
      outcomes.every((outcome) => ['blackjack', 'win', 'draw', 'lose'].includes(outcome))
    return valid ? { round, chips, bet, deck, you, dealer, phase, outcomes } : null
  } catch {
    return null
  }
}
