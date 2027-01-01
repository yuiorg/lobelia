import { describe, expect, it } from 'vitest'
import { randomAt, seededRandom } from '../../src/random.ts'
import { CHARACTERS, decide, viewOf, winRate } from './ai.ts'
import type { Decision, View } from './ai.ts'
import { CHIP, HANDS, SEATS, START_CHIPS, YOU, act, createGame, formatGame, isOver, nextHand, optionsOf, parseGame, placeOf, potOf, proceed } from './game.ts'
import type { Game } from './game.ts'

const TOTAL = START_CHIPS * SEATS
const stacks = (game: Game) => game.players.map(({ stack }) => stack)
const moves = (game: Game, ...list: ('fold' | 'call' | number)[]) =>
  list.reduce((now, move) => (typeof move === 'number' ? act(now, 'raise', move) : act(now, move))!, game)

/** 持っているチップと、配るカードを決めて始める。親は席3で、席0と席1が参加料を出す。 */
function start(chips: number[], hands: number[][], board: number[] = []): Game {
  const game = nextHand({ ...createGame(seededRandom()), hand: 0, dealer: 2, players: createGame(seededRandom()).players.map((player, i) => ({ ...player, stack: chips[i] })) }, seededRandom())
  const used = [...hands.flat(), ...board]
  const rest = Array.from({ length: 52 }, (_, i) => i).filter((card) => !used.includes(card))
  return { ...game, deck: [...board, ...rest], players: game.players.map((player, i) => (player.cards.length ? { ...player, cards: hands[i] } : player)) }
}
const toEnd = (game: Game) => {
  let now = game
  while (!now.result) now = now.turn < 0 ? proceed(now) : act(now, 'call')!
  return now
}

// スペードは 0〜12、ハートは 13〜25、クラブは 26〜38、ダイヤは 39〜51。0 が A
const ACES = [0, 13]
const KINGS = [12, 25]
const QUEENS = [11, 24]
const LOW = [1, 20]
/** 誰の役も良くならない場。 */
const DRY = [28, 43, 34, 48, 31]

describe('賭けの進み方', () => {
  it('参加料の次の人から始まり、全員がそろうと場のカードが3枚、1枚、1枚と開く', () => {
    let game = start([1000, 1000, 1000, 1000], [ACES, KINGS, QUEENS, LOW], DRY)
    expect(game.dealer).toBe(3)
    expect(stacks(game)).toEqual([990, 980, 1000, 1000])
    expect(game.turn).toBe(2)
    game = moves(game, 'call', 'call', 'call')
    // 20枚の参加料を出した人も、1回動ける
    expect(game.turn).toBe(1)
    expect(optionsOf(game)).toEqual({ call: 0, raise: { min: 40, max: 1000 } })
    game = moves(game, 'call')
    expect(game.turn).toBe(-1)
    for (const count of [3, 4, 5]) {
      game = proceed(game)
      expect(game.board).toHaveLength(count)
      expect(game.turn, '親の次の人から').toBe(0)
      game = moves(game, 'call', 'call', 'call', 'call')
    }
    game = proceed(game)
    expect(game.result).toMatchObject({ gains: [80, 0, 0, 0], winners: [0] })
    expect(game.wins).toBe(1)
  })

  it('上げられたら、先に動いた人も、もう1回選ぶ。上げる数は前に上げた数以上', () => {
    let game = start([1000, 1000, 1000, 1000], [ACES, KINGS, QUEENS, LOW])
    game = moves(game, 'call', 60)
    expect(optionsOf(game)).toEqual({ call: 50, raise: { min: 100, max: 1000 } })
    expect(act(game, 'raise', 90)).toBeNull()
    expect(act(game, 'raise', 105)).toBeNull()
    expect(act(game, 'raise', 1010)).toBeNull()
    game = moves(game, 'call', 'fold')
    expect(game.turn).toBe(2)
    expect(moves(game, 'call').turn).toBe(-1)
  })

  it('出さずに続けられるときは、降りられない', () => {
    expect(act(moves(start([1000, 1000, 1000, 1000], [ACES, KINGS, QUEENS, LOW]), 'call', 'call', 'call'), 'fold')).toBeNull()
  })

  it('みんなが降りたら、合わせられなかった分が戻り、残りをもらう。手は見せない', () => {
    const game = proceed(moves(start([1000, 1000, 1000, 1000], [LOW, KINGS, QUEENS, ACES]), 'fold', 'fold', 500, 'fold'))
    expect(game.result).toEqual({ gains: [40, 0, 0, 0], winners: [0], strengths: [null, null, null, null] })
    expect(stacks(game)).toEqual([1020, 980, 1000, 1000])
  })

  it('少ないチップで全部を出した人は、その分だけもらえ、残りは次に強い人がもらう', () => {
    const game = toEnd(moves(start([100, 300, 2600, 1000], [ACES, KINGS, QUEENS, LOW], DRY), 1000, 'fold', 'call', 'call'))
    // 100 ずつの 300 は席0、200 ずつの 400 は席1。席2には、合わせられなかった 700 が戻る
    expect(game.result).toMatchObject({ gains: [300, 400, 0, 0], winners: [0] })
    expect(stacks(game)).toEqual([300, 400, 2300, 1000])
  })

  it('全部を出した人だけになったら、もう賭けずに最後まで開く', () => {
    let game = moves(start([1000, 1000, 1000, 1000], [ACES, KINGS, QUEENS, LOW], DRY), 1000, 'fold', 'call', 'fold')
    for (const count of [3, 4, 5]) {
      game = proceed(game)
      expect(game).toMatchObject({ turn: -1, result: null })
      expect(game.board).toHaveLength(count)
    }
    expect(stacks(proceed(game))).toEqual([2020, 980, 0, 1000])
  })

  it('最小より少ない数で全部を出されたときは、もう動いた人は上げ直せない', () => {
    const game = moves(start([1000, 130, 1870, 1000], [ACES, KINGS, QUEENS, LOW]), 100, 'fold', 'call', 130)
    expect(game.turn).toBe(2)
    expect(optionsOf(game)).toEqual({ call: 30, raise: null })
  })

  it('同じ強さなら分け合い、割り切れない分は親の次の人がもらう', () => {
    // 場だけでいちばん強いストレートができる。席0は 10、席3は 60 を残して降りる
    let game = moves(start([1000, 1000, 1000, 1000], [LOW, [14, 7], QUEENS, [27, 46]], [9, 23, 37, 51, 26]), 60, 'call', 'fold', 'call')
    game = moves(proceed(game), 'call', 50, 'fold', 'call')
    game = toEnd(game)
    expect(game.result!.winners).toEqual([1, 2])
    expect(game.result!.gains).toEqual([0, 150, 140, 0])
    expect(stacks(game).reduce((sum, stack) => sum + stack)).toBe(TOTAL)
  })

  it('2人だけになったら、親が先に少ない参加料を出して、先に動く', () => {
    const game = start([2000, 0, 2000, 0], [ACES, [], QUEENS, []])
    expect(game.dealer).toBe(0)
    expect(stacks(game)).toEqual([1990, 0, 1980, 0])
    expect(game.turn).toBe(0)
    expect(proceed(moves(game, 'call', 'call')).turn).toBe(2)
  })
})

describe('1ゲーム', () => {
  /** you の選び方で、終わりまで遊ぶ。途中で、チップの数と保存の形が正しいことも確かめる。 */
  function playGame(random: () => number, you: (view: View) => Decision, check = false): Game {
    let game = createGame(random)
    for (let i = 0; i < 2000; i++) {
      if (check) {
        expect(stacks(game).reduce((sum, stack) => sum + stack) + (game.result ? 0 : potOf(game))).toBe(TOTAL)
        expect(stacks(game).every((stack) => stack >= 0 && stack % CHIP === 0)).toBe(true)
        expect(parseGame(formatGame(game))).toEqual(game)
      }
      if (game.result) {
        if (isOver(game)) return game
        game = nextHand(game, random)
      } else if (game.turn < 0) game = proceed(game)
      else {
        const view = viewOf(game)
        const decision = game.turn === YOU ? you(view) : decide(view, CHARACTERS[game.turn]!, random)
        game = act(game, decision.move, decision.move === 'raise' ? decision.to : 0)!
        expect(game, '決まりどおりに動く').not.toBeNull()
      }
    }
    throw new Error('終わらない')
  }

  it('でたらめに動いても、チップは増えも減りもせず、8回以内に終わる', () => {
    const random = randomAt(5, 0)
    for (let i = 0; i < 40; i++) {
      const game = playGame(random, ({ call, raise }) => {
        const dice = random()
        if (raise && dice > 0.6) return { move: 'raise', to: Math.max(raise.min, Math.floor((raise.max * random() ** 2) / CHIP) * CHIP) }
        return { move: call > 0 && dice < 0.2 ? 'fold' : 'call' }
      }, true)
      expect(game.hand).toBeLessThanOrEqual(HANDS)
      expect(placeOf(game, YOU)).toBeGreaterThanOrEqual(1)
    }
  })

  it('強さを考えて賭けるほうが、最後まで降りないより、ずっと多く残る', { timeout: 30_000 }, () => {
    const average = (you: (view: View, random: () => number) => Decision) => {
      const random = randomAt(9, 0)
      let sum = 0
      for (let i = 0; i < 80; i++) sum += playGame(random, (view) => you(view, random)).players[YOU].stack
      return sum / 80
    }
    const careless = average(() => ({ move: 'call' }))
    const thoughtful = average((view, random) => decide(view, CHARACTERS[2]!, random))
    expect(careless).toBeLessThan(700)
    expect(thoughtful).toBeGreaterThan(careless + 200)
  })
})

describe('相手の考え方', () => {
  it('ほかの人の伏せ札と山札が違っても、選ぶことは変わらない', () => {
    for (let seed = 1; seed < 30; seed++) {
      const game = proceed(moves(start([1000, 1000, 1000, 1000], [LOW, KINGS, QUEENS, ACES]), 'call', 'call', 'call', 'call'))
      const mine = { ...game, turn: 1 }
      const swapped = { ...mine, deck: [...mine.deck].reverse(), players: mine.players.map((player, i) => (i === 1 ? player : { ...player, cards: mine.players[(i + 2) % 4].cards })) }
      const choose = (now: Game) => decide(viewOf(now), CHARACTERS[1]!, randomAt(seed, 0))
      expect(choose(swapped)).toEqual(choose(mine))
    }
  })

  it('勝てる割合の見積もりが、知られている値に近い', () => {
    const rate = (cards: number[], rivals: number) => winRate({ cards, board: [], rivals }, randomAt(1, 0), 4000)
    // A のペアは 1人に 85%、3人に 64%。7 と 2 は 1人に 35%
    expect(rate(ACES, 1)).toBeCloseTo(0.85, 1)
    expect(rate(ACES, 3)).toBeCloseTo(0.64, 1)
    expect(rate([6, 14], 1)).toBeCloseTo(0.35, 1)
  })

  it('弱い手に全部を賭けられたら、みんな降りる', () => {
    const game = moves(start([1000, 1000, 1000, 1000], [[6, 14], [6, 14], [6, 14], [6, 14]]), 1000)
    for (const turn of [0, 1, 3]) {
      const view = viewOf({ ...game, turn })
      expect(decide(view, CHARACTERS[turn || 2]!, seededRandom())).toEqual({ move: 'fold' })
    }
  })
})

it('壊れた保存は読まない', () => {
  const game = createGame(seededRandom())
  expect(parseGame(null)).toBeNull()
  expect(parseGame('{')).toBeNull()
  expect(parseGame(formatGame({ ...game, turn: 9 }))).toBeNull()
  expect(parseGame(formatGame({ ...game, deck: game.deck.slice(1) }))).toBeNull()
  expect(parseGame(formatGame({ ...game, players: game.players.map((player) => ({ ...player, stack: 5000 })) }))).toBeNull()
})
