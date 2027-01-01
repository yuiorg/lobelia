import { expect, it } from 'vitest'
import { seededRandom } from '../../src/random.ts'
import { BETS, START_CHIPS, canDouble, createGame, deal, double, formatGame, hit, isOver, isSafe, nextRound, parseGame, payoutOf, stand, totalOf } from './game.ts'
import type { Game } from './game.ts'

/** 1（A）から 13（K）の数字で手を書く。マークは勝ち負けに関わらない。 */
const hand = (...ranks: number[]) => ranks.map((rank, i) => (i % 4) * 13 + rank - 1)

/** 次に引くカードを、draws の順に決めておく。 */
const playing = (you: number[], dealer: number[], draws: number[] = [], changes: Partial<Game> = {}): Game => ({
  ...createGame(),
  chips: 900,
  bet: 100,
  you: hand(...you),
  dealer: hand(...dealer),
  deck: hand(...draws).reverse(),
  phase: 'play',
  ...changes,
})

it('絵札は10、Aは11で、こえるときだけ1と数える', () => {
  expect(totalOf(hand(13, 12))).toEqual({ total: 20, soft: false })
  expect(totalOf(hand(1, 6))).toEqual({ total: 17, soft: true })
  expect(totalOf(hand(1, 6, 10))).toEqual({ total: 17, soft: false })
  expect(totalOf(hand(1, 1, 9))).toEqual({ total: 21, soft: true })
})

it('次の1枚で21をこえるかもしれない手だけ、安全ではない', () => {
  expect([hand(5, 6), hand(1, 9), hand(10, 2), hand(1, 5, 10)].map(isSafe)).toEqual([true, true, false, false])
})

it('相手は17以上になるまで引き、21に近いほうが勝つ', () => {
  expect(stand(playing([10, 9], [10, 2], [4, 2]))).toMatchObject({ phase: 'done', outcomes: ['win'], chips: 1100 })
  expect(stand(playing([10, 7], [10, 2], [4, 2])).outcomes).toEqual(['lose'])
  expect(stand(playing([10, 8], [10, 2], [4, 2]))).toMatchObject({ outcomes: ['draw'], chips: 1000 })
  expect(stand(playing([10, 2], [10, 6], [10])).outcomes).toEqual(['win'])
  expect(stand(playing([10, 8], [1, 6], [4])).dealer).toHaveLength(2)
})

it('21をこえたら、相手が引く前に負ける。21になったら自動で止まる', () => {
  expect(hit(playing([10, 6], [10, 2], [10, 9]))).toMatchObject({ phase: 'done', outcomes: ['lose'], chips: 900, dealer: hand(10, 2) })
  expect(hit(playing([10, 6], [10, 7], [5]))).toMatchObject({ phase: 'done', outcomes: ['win'] })
  expect(hit(playing([2, 3], [10, 7], [5])).phase).toBe('play')
})

it('最初の2枚で21なら、配ったときに決まり、賭けの1.5倍が増える', () => {
  const random = seededRandom()
  const seen = new Set<string>()
  for (let i = 0; i < 2000; i++) {
    const { phase, you, dealer, outcomes, chips } = deal(createGame(), 100, random)
    const [mine, theirs] = [you, dealer].map((cards) => totalOf(cards).total === 21)
    expect(phase).toBe(mine || theirs ? 'done' : 'play')
    if (phase === 'play') continue
    const expected = mine && theirs ? 'draw' : mine ? 'blackjack' : 'lose'
    expect([outcomes[0], chips]).toEqual([expected, { draw: 1000, blackjack: 1150, lose: 900 }[expected]])
    seen.add(expected)
  }
  expect(seen.size).toBe(3)
  expect(payoutOf('blackjack', 150)).toBe(380)
})

it('2倍は、最初の2枚で、チップが足りるときだけ。1枚だけ引いて止まる', () => {
  expect(double(playing([5, 6], [10, 7], [9]))).toMatchObject({ bet: 200, outcomes: ['win'], chips: 1200 })
  expect(double(playing([5, 6], [10, 7], [2]))).toMatchObject({ outcomes: ['lose'], chips: 800 })
  expect(canDouble(playing([5, 6], [10, 7], [], { chips: 90 }))).toBe(false)
  expect(canDouble(playing([2, 3, 4], [10, 7]))).toBe(false)
})

it('持っている分より多くは賭けられず、チップがなくなったら終わる', () => {
  const game = createGame()
  expect(deal(game, START_CHIPS + 100, Math.random)).toBe(game)
  const broke = stand(playing([10, 2], [10, 9], [], { chips: 0, bet: 1000 }))
  expect(isOver(broke)).toBe(true)
  expect(nextRound(broke)).toBe(broke)
})

it('保存した文字列から続きに戻せ、壊れていたら読まない', () => {
  const game = createGame()
  const played = Array.from({ length: 20 }, () => deal(game, 100, seededRandom())).find(({ phase }) => phase === 'play')!
  for (const state of [game, played, stand(played), nextRound(stand(played))]) expect(parseGame(formatGame(state))).toEqual(state)
  for (const change of [{ round: 11 }, { chips: -10 }, { bet: 0 }, { you: [0, 0] }, { phase: 'x' }, { outcomes: ['win'] }]) {
    expect(parseGame(JSON.stringify({ ...played, ...change }))).toBeNull()
  }
  for (const text of [null, '', '{', 'null']) expect(parseGame(text)).toBeNull()
})

it('考えて遊ぶほうがチップが残り、どの手でも最後まで終わる', () => {
  const random = seededRandom()
  const average = (wantsCard: (game: Game) => boolean) => {
    let sum = 0
    for (let i = 0; i < 3000; i++) {
      let game = createGame()
      while (!isOver(game)) {
        game = deal(nextRound(game), Math.min(BETS[0], nextRound(game).chips), random)
        while (game.phase === 'play') game = wantsCard(game) ? hit(game) : stand(game)
      }
      sum += game.chips
    }
    return sum / 3000
  }
  const careful = average(({ you, dealer }) => isSafe(you) ? totalOf(you).total < 18 : totalOf(you).total < (totalOf([dealer[0]]).total > 6 ? 17 : 13))
  const careless = average(() => random() < 0.5)
  expect(careful).toBeGreaterThan(900)
  expect(careful).toBeLessThan(1050)
  expect(careless).toBeLessThan(careful - 150)
})
