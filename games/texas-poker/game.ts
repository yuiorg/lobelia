import { shuffle } from '../../src/cards.ts'
import type { Card } from '../../src/cards.ts'
import { strengthOf } from './hands.ts'

export const YOU = 0
export const SEATS = 4
/** 1ゲームの勝負の数。終わったときのチップの数が得点になる。 */
export const HANDS = 8
export const START_CHIPS = 1000
/** チップは、いつもこの数ずつ動かす。 */
export const CHIP = 10
/** 勝負の前に、2人が順番に出す参加料。 */
export const BLINDS = [10, 20] as const

export type Move = 'blind' | 'fold' | 'check' | 'call' | 'raise'
export type Player = {
  stack: number
  /** 今の周で出した数と、この勝負で出した数。 */
  bet: number
  paid: number
  /** チップがなくなって抜けた人は、空になる。 */
  cards: readonly Card[]
  folded: boolean
  /** 今の周で、もう動いたか。上げられたら、また動ける。 */
  acted: boolean
  last: Move | null
}
export type Result = {
  /** もらった数。 */
  gains: readonly number[]
  /** いちばん強かった人。引き分けなら何人もいる。 */
  winners: readonly number[]
  /** 見せ合ったときの強さ。見せなかった人は null。 */
  strengths: readonly (number | null)[]
}
export type Game = {
  /** 何回目の勝負か。1 から数える。 */
  hand: number
  dealer: number
  deck: readonly Card[]
  board: readonly Card[]
  players: readonly Player[]
  /** 次に動く人。誰も動かないときは -1 で、proceed で先へ進める。 */
  turn: number
  /** 今の周で、残るために出す数と、次に上げるときに増やす最小の数。 */
  bet: number
  step: number
  /** 今の周で上げた回数。 */
  raises: number
  result: Result | null
  /** あなたが勝った数と、見せ合ったときのいちばん強い手。 */
  wins: number
  best: number
}

const NEW_PLAYER: Player = { stack: START_CHIPS, bet: 0, paid: 0, cards: [], folded: false, acted: false, last: null }

export const inHand = ({ cards, folded }: Player) => cards.length > 0 && !folded
const canAct = (player: Player) => inHand(player) && player.stack > 0
export const potOf = ({ players }: Game) => players.reduce((sum, { paid }) => sum + paid, 0)

/** from の次から数えて、あてはまる最初の人。いなければ -1。 */
function nextSeat(players: readonly Player[], from: number, test: (player: Player) => boolean): number {
  for (let i = 1; i <= SEATS; i++) if (test(players[(from + i) % SEATS])) return (from + i) % SEATS
  return -1
}

const change = (players: readonly Player[], seat: number, changes: Partial<Player>) =>
  players.map((player, i) => (i === seat ? { ...player, ...changes } : player))

function pay(players: readonly Player[], seat: number, amount: number, changes: Partial<Player>) {
  const { stack, bet, paid } = players[seat]
  const paying = Math.min(stack, amount)
  return change(players, seat, { stack: stack - paying, bet: bet + paying, paid: paid + paying, ...changes })
}

export const createGame = (random: () => number): Game =>
  deal({ hand: 1, dealer: Math.floor(random() * SEATS), players: Array(SEATS).fill(NEW_PLAYER), wins: 0, best: 0 }, random)

export const nextHand = (game: Game, random: () => number): Game =>
  deal({ ...game, hand: game.hand + 1, dealer: nextSeat(game.players, game.dealer, ({ stack }) => stack > 0) }, random)

function deal({ hand, dealer, players: before, wins, best }: Pick<Game, 'hand' | 'dealer' | 'players' | 'wins' | 'best'>, random: () => number): Game {
  const deck = shuffle(random)
  let players: readonly Player[] = before.map(({ stack }) => ({ ...NEW_PLAYER, stack, cards: stack > 0 ? deck.splice(0, 2) : [] }))
  // 2人だけのときは、親が少ないほうの参加料を出す
  const small = players.filter(inHand).length === 2 ? dealer : nextSeat(players, dealer, inHand)
  const big = nextSeat(players, small, inHand)
  players = pay(players, small, BLINDS[0], { last: 'blind' })
  players = pay(players, big, BLINDS[1], { last: 'blind' })
  return passTurn({ hand, dealer, deck, board: [], players, turn: -1, bet: BLINDS[1], step: BLINDS[1], raises: 0, result: null, wins, best }, big)
}

/** from の次に動く人へ回す。いなければ、この周を終える。 */
function passTurn(game: Game, from: number): Game {
  const { players, bet } = game
  const several = players.filter(canAct).length > 1
  const turn = players.filter(inHand).length < 2 ? -1 : nextSeat(players, from, (player) => canAct(player) && (player.bet < bet || (several && !player.acted)))
  return { ...game, turn, players: turn < 0 ? refund(players) : players }
}

/** 誰も合わせられなかった分は、出した人に戻す。 */
function refund(players: readonly Player[]): readonly Player[] {
  const [most, second] = players.map(({ paid }) => paid).sort((a, b) => b - a)
  if (most === second) return players
  const seat = players.findIndex(({ paid }) => paid === most)
  const { stack, bet, paid } = players[seat]
  const back = most - second
  return change(players, seat, { stack: stack + back, bet: bet - back, paid: paid - back })
}

export type Options = {
  /** 残るために出す数。0 なら、出さずに続けられる。 */
  call: number
  /** 上げるときの、今の周で出す合計の範囲。上げられないときは null。 */
  raise: { min: number; max: number } | null
}

/** 番が来た人にできること。 */
export function optionsOf({ players, turn, bet, step }: Game): Options {
  const { stack, bet: mine, acted } = players[turn]
  const max = mine + stack
  const others = players.some((player, seat) => seat !== turn && canAct(player))
  return {
    call: Math.min(stack, bet - mine),
    // 最小より少ない数で全部を出されたときは、もう動いた人は上げ直せない
    raise: max > bet && others && !acted ? { min: Math.min(max, bet + step), max } : null,
  }
}

/** 番が来た人が動く。raise では、to に今の周で出す合計を渡す。できない動きなら null。 */
export function act(game: Game, move: 'fold' | 'call' | 'raise', to = 0): Game | null {
  const { players, turn, bet, step, raises } = game
  if (turn < 0) return null
  const { call, raise } = optionsOf(game)
  if (move === 'fold') return call === 0 ? null : passTurn({ ...game, players: change(players, turn, { folded: true, last: 'fold' }) }, turn)
  if (move === 'call') return passTurn({ ...game, players: pay(players, turn, call, { acted: true, last: call === 0 ? 'check' : 'call' }) }, turn)
  if (!raise || to < raise.min || to > raise.max || to % CHIP !== 0) return null
  const full = to - bet >= step
  const reopened = full ? players.map((player) => ({ ...player, acted: false })) : players
  return passTurn(
    {
      ...game,
      players: pay(reopened, turn, to - players[turn].bet, { acted: true, last: 'raise' }),
      bet: to,
      step: full ? to - bet : step,
      raises: raises + 1,
    },
    turn,
  )
}

/** 誰も動かないときに、場のカードを出すか、勝ち負けを決める。 */
export function proceed(game: Game): Game {
  const { players, deck, board, dealer } = game
  if (game.turn >= 0 || game.result) return game
  if (players.filter(inHand).length < 2 || board.length === 5) return settle(game)
  const count = board.length === 0 ? 3 : 1
  const next: Game = {
    ...game,
    board: [...board, ...deck.slice(0, count)],
    deck: deck.slice(count),
    players: players.map((player) => ({ ...player, bet: 0, acted: false, last: player.last === 'fold' ? 'fold' : null })),
    bet: 0,
    step: BLINDS[1],
    raises: 0,
  }
  return passTurn(next, dealer)
}

function settle(game: Game): Game {
  const { players, board, dealer } = game
  const showdown = players.filter(inHand).length > 1
  const strengths = players.map((player) => (showdown && inHand(player) ? strengthOf([...player.cards, ...board]) : null))
  const strongest = (seats: readonly number[]) => {
    const top = Math.max(...seats.map((seat) => strengths[seat] ?? 0))
    return seats.filter((seat) => (strengths[seat] ?? 0) === top)
  }
  const live = players.flatMap((player, seat) => (inHand(player) ? [seat] : []))
  const gains = players.map(() => 0)
  // 少ないチップで全部を出した人は、出した数までの分しかもらえないので、段に分けて配る
  let below = 0
  for (const level of [...new Set(live.map((seat) => players[seat].paid))].sort((a, b) => a - b)) {
    let pot = players.reduce((sum, { paid }) => sum + Math.max(0, Math.min(paid, level) - below), 0)
    const winners = strongest(live.filter((seat) => players[seat].paid >= level))
    const share = Math.floor(pot / winners.length / CHIP) * CHIP
    // 割り切れない分は、親の次の人から1つずつ
    for (const seat of winners.sort((a, b) => ((a - dealer - 1 + SEATS) % SEATS) - ((b - dealer - 1 + SEATS) % SEATS))) {
      const extra = pot - share * winners.length >= CHIP ? CHIP : 0
      gains[seat] += share + extra
      pot -= extra
    }
    below = level
  }
  return {
    ...game,
    players: players.map((player, seat) => ({ ...player, stack: player.stack + gains[seat], bet: 0 })),
    result: { gains, winners: strongest(live), strengths },
    wins: game.wins + (gains[YOU] > 0 ? 1 : 0),
    best: Math.max(game.best, strengths[YOU] ?? 0),
  }
}

/** 全部の勝負が終わったか、あなたか相手のチップがなくなったか。 */
export const isOver = ({ result, hand, players }: Game) =>
  result !== null && (hand >= HANDS || players[YOU].stack === 0 || players.every(({ stack }, seat) => seat === YOU || stack === 0))

/** チップの多さの順位。1 から数える。 */
export const placeOf = ({ players }: Game, seat: number) => 1 + players.filter(({ stack }) => stack > players[seat].stack).length

// ---- 保存 ----

export const formatGame = (game: Game) => JSON.stringify(game)

/** 保存した文字列を戻す。なかったり、つじつまが合わなかったりしたら null。 */
export function parseGame(saved: string | null): Game | null {
  try {
    const game = JSON.parse(saved ?? '') as Game
    const { players, deck, board, turn, dealer, hand, result } = game
    const cards = [...deck, ...board, ...players.flatMap((player) => player.cards)]
    const chips = players.reduce((sum, { stack, paid }) => sum + stack + (result ? 0 : paid), 0)
    const fine =
      players.length === SEATS &&
      players.every(({ stack, paid, bet }) => [stack, paid, bet].every((n) => Number.isInteger(n) && n >= 0)) &&
      chips === START_CHIPS * SEATS &&
      cards.length === 52 &&
      new Set(cards).size === 52 &&
      cards.every((card) => Number.isInteger(card) && card >= 0 && card < 52) &&
      [0, 3, 4, 5].includes(board.length) &&
      Number.isInteger(hand) && hand >= 1 && hand <= HANDS &&
      players[dealer] !== undefined &&
      (turn === -1 || canAct(players[turn])) &&
      [game.bet, game.step, game.raises, game.wins, game.best].every(Number.isFinite) &&
      (result === null || [result.gains, result.strengths].every((list) => list.length === SEATS))
    return fine ? game : null
  } catch {
    return null
  }
}
