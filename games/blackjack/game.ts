import { rankOf, shuffle } from '../../src/cards.ts'
import type { Card } from '../../src/cards.ts'

export const ROUNDS = 10
export const START_CHIPS = 1000
/** 賭けられる額。ほかに、持っているチップを全部賭けられる。 */
export const BETS = [100, 200, 500] as const
/** ディーラーは、この合計になるまで引く。 */
export const DEALER_STOPS = 17

/** 席は4つ。0 があなたで、残りはコンピューター。この順に引く。 */
export const SEATS = 4
export const YOU = 0

export type Outcome = 'blackjack' | 'win' | 'draw' | 'lose'

export type Player = {
  /** 手元のチップ。賭けている分は含まない。 */
  chips: number
  bet: number
  /** チップがなくて休んでいる人は、空。 */
  cards: readonly Card[]
  /** 今回の勝ち負け。決まるまでと、休んでいる人は null。 */
  outcome: Outcome | null
}

export type Game = {
  /** 何回目か。1 から ROUNDS まで。 */
  round: number
  players: readonly Player[]
  /** ディーラーの手。2枚目は、みんなの番が終わるまで裏向きで見せる。 */
  dealer: readonly Card[]
  /** 残りの山。後ろから引く。 */
  deck: readonly Card[]
  /** bet: 賭ける額を選ぶ、play: あなたの番、done: 勝ち負けが決まった */
  phase: 'bet' | 'play' | 'done'
  /** あなたの、終わった回の結果。古い順。 */
  outcomes: readonly Outcome[]
}

const waiting = (chips: number): Player => ({ chips, bet: 0, cards: [], outcome: null })

export const createGame = (): Game => ({
  round: 1,
  players: Array.from({ length: SEATS }, () => waiting(START_CHIPS)),
  dealer: [],
  deck: [],
  phase: 'bet',
  outcomes: [],
})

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

function outcomeOf(cards: readonly Card[], dealer: readonly Card[]): Outcome {
  if (isBust(cards)) return 'lose'
  if (isBlackjack(cards) || isBlackjack(dealer)) return isBlackjack(cards) ? (isBlackjack(dealer) ? 'draw' : 'blackjack') : 'lose'
  const difference = totalOf(cards).total - totalOf(dealer).total
  return isBust(dealer) || difference > 0 ? 'win' : difference === 0 ? 'draw' : 'lose'
}

/** 賭けた分も入れて、戻ってくるチップ。ブラックジャックの1.5倍は、10の位に切り上げる。 */
export function payoutOf(outcome: Outcome, bet: number): number {
  if (outcome === 'lose') return 0
  if (outcome === 'draw') return bet
  return bet + (outcome === 'win' ? bet : Math.ceil((bet * 1.5) / 10) * 10)
}

/** コンピューターが、もう1枚引くか。upcard は、表になっているディーラーのカード。席ごとに性格が違う。 */
export function wantsCard(seat: number, cards: readonly Card[], upcard: Card): boolean {
  const { total, soft } = totalOf(cards)
  // どんぐりは慎重で、21をこえるかもしれないときは引かない
  if (seat === 1) return isSafe(cards) && total < 17
  if (soft) return total < 18
  // ボタンはよく考え、ディーラーが21をこえやすいカード（2から6）なら、早めに止める。ほしは強気
  if (seat === 2) return total < (rankOf(upcard) >= 2 && rankOf(upcard) <= 6 ? 13 : 17)
  return total < 18
}

/** コンピューターが賭ける額。 */
export function rivalBet(seat: number, chips: number, random: () => number): number {
  const wish = seat === 1 ? 100 : seat === 2 ? (chips > START_CHIPS ? 200 : 100) : random() < 0.25 ? 500 : 200
  return Math.min(wish, chips)
}

/** あなたの番のあと、ほかの3人とディーラーに引かせて、みんなの勝ち負けを決める。 */
function finish(game: Game): Game {
  const deck = [...game.deck]
  const dealer = [...game.dealer]
  const hands = game.players.map(({ cards }, seat) => {
    const hand = [...cards]
    // ディーラーがブラックジャックなら、もう誰も引かない
    if (seat !== YOU && hand.length > 0 && !isBlackjack(dealer)) while (wantsCard(seat, hand, dealer[0])) hand.push(deck.pop()!)
    return hand
  })
  // ディーラーと比べる人が残っていなければ、ディーラーは引かない
  const compared = hands.some((cards) => cards.length > 0 && !isBust(cards) && !isBlackjack(cards))
  if (compared) while (totalOf(dealer).total < DEALER_STOPS) dealer.push(deck.pop()!)
  const players = game.players.map((player, seat) => {
    const cards = hands[seat]
    if (cards.length === 0) return player
    const outcome = outcomeOf(cards, dealer)
    return { ...player, cards, outcome, chips: player.chips + payoutOf(outcome, player.bet) }
  })
  return { ...game, deck, dealer, players, phase: 'done', outcomes: [...game.outcomes, players[YOU].outcome!] }
}

/** 賭けて、2枚ずつ配る。山は毎回、52枚を切り直す。 */
export function deal(game: Game, bet: number, random: () => number): Game {
  if (game.phase !== 'bet' || bet <= 0 || bet > game.players[YOU].chips) return game
  const deck = shuffle(random)
  const bets = game.players.map(({ chips }, seat) => (seat === YOU ? bet : rivalBet(seat, chips, random)))
  const hands: Card[][] = bets.map(() => [])
  const dealer: Card[] = []
  for (let i = 0; i < 2; i++) {
    bets.forEach((bet, seat) => bet > 0 && hands[seat].push(deck.pop()!))
    dealer.push(deck.pop()!)
  }
  const players = game.players.map(({ chips }, seat) => ({ chips: chips - bets[seat], bet: bets[seat], cards: hands[seat], outcome: null }))
  const dealt: Game = { ...game, players, dealer, deck, phase: 'play' }
  return isBlackjack(hands[YOU]) || isBlackjack(dealer) ? finish(dealt) : dealt
}

const withYou = (game: Game, changes: Partial<Player>): Game => ({
  ...game,
  players: game.players.map((player, seat) => (seat === YOU ? { ...player, ...changes } : player)),
})

/** 1枚引く。21になったら、自動で止める。 */
export function hit(game: Game): Game {
  if (game.phase !== 'play') return game
  const cards = [...game.players[YOU].cards, game.deck.at(-1)!]
  const next = { ...withYou(game, { cards }), deck: game.deck.slice(0, -1) }
  return totalOf(cards).total >= 21 ? finish(next) : next
}

export const stand = (game: Game): Game => (game.phase === 'play' ? finish(game) : game)

export function canDouble({ phase, players }: Game): boolean {
  const { chips, bet, cards } = players[YOU]
  return phase === 'play' && cards.length === 2 && chips >= bet
}

/** 賭けを2倍にし、1枚だけ引いて止める。 */
export function double(game: Game): Game {
  if (!canDouble(game)) return game
  const { chips, bet } = game.players[YOU]
  return stand(hit(withYou(game, { chips: chips - bet, bet: bet * 2 })))
}

/** 全部の回が終わったか、あなたのチップがなくなった。 */
export const isOver = (game: Game) => game.phase === 'done' && (game.round === ROUNDS || game.players[YOU].chips === 0)

export const nextRound = (game: Game): Game =>
  game.phase !== 'done' || isOver(game)
    ? game
    : { ...game, round: game.round + 1, players: game.players.map(({ chips }) => waiting(chips)), dealer: [], deck: [], phase: 'bet' }

/** 4人の中で何番目にチップが多いか。1 がいちばん。同じなら、上の順位にする。 */
export const placeOf = ({ players }: Game) => players.filter(({ chips }) => chips > players[YOU].chips).length + 1

export const formatGame = (game: Game) => JSON.stringify(game)

const OUTCOMES: readonly unknown[] = ['blackjack', 'win', 'draw', 'lose']

/** 保存した文字列をゲームに戻す。なかったり壊れていたりしたら null。 */
export function parseGame(saved: string | null): Game | null {
  try {
    const { round, players, dealer, deck, phase, outcomes } = JSON.parse(saved ?? '') as Game
    const isAmount = (value: unknown) => Number.isSafeInteger(value) && Number(value) >= 0 && Number(value) % 10 === 0
    const cards = [...deck, ...dealer, ...players.flatMap((player) => player.cards)]
    const whole = cards.length === 52 && cards.toSorted((a, b) => a - b).every((card, i) => card === i) && dealer.length >= 2
    const isPlayer = ({ chips, bet, cards, outcome }: Player, seat: number) => {
      if (!isAmount(chips) || !isAmount(bet)) return false
      const playing = phase !== 'bet' && (seat === YOU || bet > 0)
      if (!playing) return cards.length === 0 && bet === 0 && outcome === null && (seat !== YOU || chips > 0)
      return cards.length >= 2 && bet > 0 && (phase === 'done' ? OUTCOMES.includes(outcome) : outcome === null)
    }
    const valid =
      Number.isInteger(round) &&
      round >= 1 &&
      round <= ROUNDS &&
      players.length === SEATS &&
      players.every(isPlayer) &&
      (phase === 'bet' ? cards.length === 0 : (phase === 'play' || phase === 'done') && whole) &&
      outcomes.length === (phase === 'done' ? round : round - 1) &&
      outcomes.every((outcome) => OUTCOMES.includes(outcome))
    return valid ? { round, players: players.map(({ chips, bet, cards, outcome }) => ({ chips, bet, cards, outcome })), dealer, deck, phase, outcomes } : null
  } catch {
    return null
  }
}
