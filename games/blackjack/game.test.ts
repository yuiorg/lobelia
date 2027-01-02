import { expect, it } from 'vitest'
import { seededRandom } from '../../src/random.ts'
import { BETS, SEATS, START_CHIPS, YOU, canDouble, createGame, deal, double, formatGame, hit, isBlackjack, isBust, isOver, isSafe, nextRound, parseGame, payoutOf, placeOf, stand, totalOf, wantsCard } from './game.ts'
import type { Game, Player } from './game.ts'

/** 1（A）から 13（K）の数字で手を書く。マークは勝ち負けに関わらない。 */
const hand = (...ranks: number[]) => ranks.map((rank, i) => (i % 4) * 13 + rank - 1)

/** ほかの3人は休ませ、次に引くカードを、draws の順に決めておく。 */
const playing = (you: number[], dealer: number[], draws: number[] = [], changes: Partial<Player> = {}): Game => ({
  ...createGame(),
  players: [
    { chips: 900, bet: 100, cards: hand(...you), outcome: null, ...changes },
    ...Array.from({ length: SEATS - 1 }, () => ({ chips: 0, bet: 0, cards: [], outcome: null })),
  ],
  dealer: hand(...dealer),
  deck: hand(...draws).reverse(),
  phase: 'play',
})
/** あなたの結果と、残ったチップ。 */
const yours = (game: Game) => [game.players[YOU].outcome, game.players[YOU].chips]

it('絵札は10、Aは11で、こえるときだけ1と数える', () => {
  expect(totalOf(hand(13, 12))).toEqual({ total: 20, soft: false })
  expect(totalOf(hand(1, 6))).toEqual({ total: 17, soft: true })
  expect(totalOf(hand(1, 6, 10))).toEqual({ total: 17, soft: false })
  expect(totalOf(hand(1, 1, 9))).toEqual({ total: 21, soft: true })
})

it('次の1枚で21をこえるかもしれない手だけ、安全ではない', () => {
  expect([hand(5, 6), hand(1, 9), hand(10, 2), hand(1, 5, 10)].map(isSafe)).toEqual([true, true, false, false])
})

it('ディーラーは17以上になるまで引き、21に近いほうが勝つ', () => {
  expect(yours(stand(playing([10, 9], [10, 2], [4, 2])))).toEqual(['win', 1100])
  expect(yours(stand(playing([10, 7], [10, 2], [4, 2])))).toEqual(['lose', 900])
  expect(yours(stand(playing([10, 8], [10, 2], [4, 2])))).toEqual(['draw', 1000])
  expect(yours(stand(playing([10, 2], [10, 6], [10])))).toEqual(['win', 1100])
  expect(stand(playing([10, 8], [1, 6], [4])).dealer).toHaveLength(2)
})

it('21をこえたら負け、比べる人がいなければディーラーは引かない。21になったら自動で止まる', () => {
  const bust = hit(playing([10, 6], [10, 2], [10, 9]))
  expect(yours(bust)).toEqual(['lose', 900])
  expect(bust.dealer).toEqual(hand(10, 2))
  expect(hit(playing([10, 6], [10, 7], [5])).outcomes).toEqual(['win'])
  expect(hit(playing([2, 3], [10, 7], [5])).phase).toBe('play')
})

it('あなたが21をこえても、ほかの人が残っていれば続き、それぞれが自分の賭けで勝ち負けする', () => {
  const game = playing([10, 6], [10, 7], [10, 3])
  const players = game.players.with(1, { chips: 900, bet: 100, cards: hand(10, 9), outcome: null }).with(2, { chips: 800, bet: 200, cards: hand(9, 5), outcome: null })
  const done = hit({ ...game, players })
  expect(done.players.map(({ outcome, chips }) => [outcome, chips])).toEqual([['lose', 900], ['win', 1100], ['draw', 1000], [null, 0]])
  expect(done.outcomes).toEqual(['lose'])
  expect(placeOf(done)).toBe(3)
})

it('3人は性格どおりに引く', () => {
  const up = hand(10)[0]
  // どんぐりは21をこえるかもしれなければ止め、ほしは17でも引く
  expect([1, 2, 3].map((seat) => wantsCard(seat, hand(10, 2), up))).toEqual([false, true, true])
  expect([1, 2, 3].map((seat) => wantsCard(seat, hand(10, 7), up))).toEqual([false, false, true])
  expect(wantsCard(2, hand(10, 4), hand(6)[0])).toBe(false)
  expect([1, 2, 3].map((seat) => wantsCard(seat, hand(1, 8), up))).toEqual([false, false, false])
})

it('配ったときに、あなたかディーラーが21なら決まり、あなたのブラックジャックは1.5倍が増える', () => {
  const random = seededRandom()
  const seen = new Set<string>()
  for (let i = 0; i < 2000; i++) {
    const game = deal(createGame(), 100, random)
    const mine = isBlackjack(game.players[YOU].cards)
    const theirs = isBlackjack(game.dealer)
    expect(game.phase).toBe(mine || theirs ? 'done' : 'play')
    if (game.phase === 'play') continue
    const expected = mine && theirs ? 'draw' : mine ? 'blackjack' : 'lose'
    expect(yours(game)).toEqual([expected, { draw: 1000, blackjack: 1150, lose: 900 }[expected]])
    if (theirs) for (const { cards } of game.players) expect(cards).toHaveLength(2)
    seen.add(expected)
  }
  expect(seen.size).toBe(3)
  expect(payoutOf('blackjack', 150)).toBe(380)
})

it('2倍は、最初の2枚で、チップが足りるときだけ。1枚だけ引いて止まる', () => {
  expect(yours(double(playing([5, 6], [10, 7], [9])))).toEqual(['win', 1200])
  expect(yours(double(playing([5, 6], [10, 7], [2])))).toEqual(['lose', 800])
  expect(canDouble(playing([5, 6], [10, 7], [], { chips: 90 }))).toBe(false)
  expect(canDouble(playing([2, 3, 4], [10, 7]))).toBe(false)
})

it('持っている分より多くは賭けられず、あなたのチップがなくなったら終わる', () => {
  const game = createGame()
  expect(deal(game, START_CHIPS + 100, Math.random)).toBe(game)
  const broke = stand(playing([10, 2], [10, 9], [], { chips: 0, bet: 1000 }))
  expect(isOver(broke)).toBe(true)
  expect(nextRound(broke)).toBe(broke)
})

it('保存した文字列から続きに戻せ、壊れていたら読まない', () => {
  const random = seededRandom()
  const game = createGame()
  const played = Array.from({ length: 20 }, () => deal(game, 100, random)).find(({ phase }) => phase === 'play')!
  // チップのなくなった人が休んでいるとき
  const resting = deal({ ...game, players: game.players.with(3, { ...game.players[3], chips: 0 }) }, 100, () => 0.3)
  for (const state of [game, played, stand(played), nextRound(stand(played)), resting]) expect(parseGame(formatGame(state))).toEqual(state)
  for (const change of [{ round: 11 }, { players: [] }, { players: played.players.with(1, game.players[0]) }, { dealer: [0, 0] }, { phase: 'x' }, { outcomes: ['win'] }]) {
    expect(parseGame(JSON.stringify({ ...played, ...change }))).toBeNull()
  }
  // ひとりで遊んでいたころの形
  for (const text of [null, '', '{', 'null', '{"round":1,"chips":1000,"bet":0,"deck":[],"you":[],"dealer":[],"phase":"bet","outcomes":[]}']) expect(parseGame(text)).toBeNull()
})

it('考えて遊ぶほうがチップが残り、どの手でも最後まで終わる', () => {
  const random = seededRandom()
  const average = (hits: (game: Game) => boolean) => {
    const sums = [0, 0, 0, 0]
    for (let i = 0; i < 2000; i++) {
      let game = createGame()
      while (!isOver(game)) {
        game = nextRound(game)
        game = deal(game, Math.min(BETS[0], game.players[YOU].chips), random)
        while (game.phase === 'play') game = hits(game) ? hit(game) : stand(game)
        for (const { cards } of game.players) expect(cards.length === 0 || totalOf(cards).total <= 31).toBe(true)
      }
      game.players.forEach(({ chips }, seat) => (sums[seat] += chips))
    }
    return sums.map((sum) => sum / 2000)
  }
  const careful = average(({ players, dealer }) => wantsCard(2, players[YOU].cards, dealer[0]))
  const careless = average(() => random() < 0.5)
  expect(careful[YOU]).toBeGreaterThan(900)
  expect(careful[YOU]).toBeLessThan(1050)
  expect(careless[YOU]).toBeLessThan(careful[YOU] - 150)
  // ほかの3人も、すぐにはチップがなくならない
  for (const chips of careful) expect(chips).toBeGreaterThan(700)
  expect(isBust(hand(10, 10, 2))).toBe(true)
})
