import { describe, expect, it } from 'vitest'
import { seededRandom } from '../../src/random.ts'
import { difference, newFace } from './faces.ts'
import {
  GOAL, JOKERS, JOKER_LEFT, MAX_SHOWN, START, canUseJoker, choose, createGame, formatGame, newcomerOf, next, parseGame, scoreOf, useJoker, usedJoker,
} from './game.ts'
import type { Game } from './game.ts'

/** score 人を見つけて、次の新入りを探しているところまで進める。 */
function playTo(score: number, random = seededRandom()): Game {
  let game = next(createGame(random), random)
  while (scoreOf(game) < score) game = next(choose(game, newcomerOf(game)), random)
  return game
}

describe('新入りさがし', () => {
  it('最初に3人が並び、始めると新入りが1人増える', () => {
    const random = seededRandom()
    const ready = createGame(random)
    expect(ready.shown).toHaveLength(START)
    const game = next(ready, random)
    expect(game.shown).toHaveLength(START + 1)
    expect(game.shown).toContain(newcomerOf(game))
    expect(scoreOf(game)).toBe(0)
  })

  it('新入りを選ぶと1点になり、前からいた子を選ぶと終わる', () => {
    const game = playTo(5)
    const found = choose(game, newcomerOf(game))
    expect([found.phase, scoreOf(found)]).toEqual(['found', 6])
    const over = choose(game, 0)
    expect([over.phase, over.wrong, scoreOf(over)]).toEqual(['over', 0, 5])
    expect(choose(over, newcomerOf(over))).toBe(over)
    expect(next(over, seededRandom())).toBe(over)
  })

  it('最後まで、色を除いても同じ子はいない。並ぶのは20人までで、必ず新入りがいる', () => {
    const random = seededRandom()
    let game = next(createGame(random), random)
    while (game.phase === 'choosing') {
      expect(game.shown).toHaveLength(Math.min(game.seen.length, MAX_SHOWN))
      expect(new Set(game.shown).size).toBe(game.shown.length)
      expect(game.shown).toContain(newcomerOf(game))
      game = next(choose(game, newcomerOf(game)), random)
    }
    expect([game.phase, scoreOf(game)]).toEqual(['cleared', GOAL])
    expect(new Set(game.seen.map(({ body, eyes, hat }) => `${body}${eyes}${hat}`)).size).toBe(START + GOAL)
  })

  it('はじめのうちは誰とも似ていない子が、先へ進むとそっくりな子が来る', () => {
    const { seen } = playTo(60)
    const gaps = seen.map((face, i) => Math.min(...seen.slice(0, i).map((other) => difference(face, other))))
    expect(Math.min(...gaps.slice(1, START + 6))).toBeGreaterThanOrEqual(2)
    expect(gaps.slice(START + 40).filter((gap) => gap === 1).length).toBeGreaterThan(10)
    expect(difference(newFace(seen.slice(0, 5), 1, seededRandom()), seen[0])).toBeGreaterThan(0)
  })

  it('ジョーカーは、新入りを含む3人に絞る。1人の新入りに1回、全部で3回まで', () => {
    const random = seededRandom()
    let game = playTo(10, random)
    expect(usedJoker(game)).toBe(false)
    for (let i = 0; i < JOKERS; i++) {
      game = useJoker(game, random)
      expect(game.shown.length - game.ruledOut.length).toBe(JOKER_LEFT)
      expect(game.ruledOut).not.toContain(newcomerOf(game))
      expect(useJoker(game, random)).toBe(game)
      // 外れとわかった子を押しても、まちがいにはならない
      expect(choose(game, game.ruledOut[0])).toBe(game)
      game = next(choose(game, newcomerOf(game)), random)
      expect(game.ruledOut).toEqual([])
    }
    expect(usedJoker(game)).toBe(true)
    expect(canUseJoker(game)).toBe(false)
  })
})

describe('保存', () => {
  it('途中のゲームを、そのまま戻せる', () => {
    const game = useJoker(playTo(30), seededRandom())
    expect(parseGame(formatGame(game))).toEqual(game)
  })

  it('ない、終わっている、壊れているときは null', () => {
    const game = playTo(4)
    const broken: unknown[] = [
      choose(game, 0),
      { ...game, shown: [0, 1] },
      { ...game, shown: [...game.shown, 999] },
      { ...game, ruledOut: [newcomerOf(game)] },
      { ...game, jokers: 9 },
      { ...game, seen: game.seen.map((face) => ({ ...face, hat: 99 })) },
      { ...game, seen: null },
    ]
    expect(parseGame(null)).toBeNull()
    for (const value of broken) expect(parseGame(JSON.stringify(value))).toBeNull()
  })
})
