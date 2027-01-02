import { describe, expect, it } from 'vitest'
import { seededRandom } from '../../src/random.ts'
import { createGame, play, undo } from './game.ts'
import type { Game } from './game.ts'
import { formatGame, parseGame } from './saved.ts'

const VALUES = [2, 0, 0, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 131072]

it('保存した盤面と得点が、そのまま戻る', () => {
  const game = {
    board: {
      size: 4 as const,
      tiles: [
        { id: 1, value: 2, x: 0, y: 0 },
        { id: 4, value: 4, x: 3, y: 0 },
        { id: 16, value: 2048, x: 3, y: 3 },
      ],
    },
    score: 21024,
    continued: true,
    seed: 12345,
    history: [],
    undos: 3,
  }
  expect(parseGame(formatGame(game), 4)).toEqual(game)
  const ended = { ...game, before: 500, endedOn: '2027-01-02' }
  expect(parseGame(formatGame(ended), 4)).toEqual(ended)
})

describe('戻すための手順', () => {
  let game: Game = createGame(4, seededRandom())
  for (let i = 0; i < 80; i++) game = play(game, (['left', 'down', 'right', 'up'] as const)[i % 4])?.game ?? game
  game = undo(game)!

  it('開き直しても、最初まで同じ盤面と得点に戻せる', () => {
    let restored: Game | null = parseGame(formatGame(game), 4)
    let expected: Game | null = game
    while (expected) {
      expect(JSON.parse(formatGame(restored!))).toEqual(JSON.parse(formatGame(expected)))
      expected = undo(expected)
      restored = undo(restored!)
    }
    expect(restored).toBeNull()
  })

  it.each([
    ['動かし方が今の盤面と合わない', { moves: 'l' }],
    ['知らない向き', { moves: 'x' }],
    ['最初の盤面がない', { start: undefined }],
  ])('%sときは、戻せないだけで続きは遊べる', (_, changes) => {
    const broken = parseGame(JSON.stringify({ ...JSON.parse(formatGame(game)), ...changes }), 4)!
    expect(broken).toMatchObject({ score: game.score, undos: 1, history: [] })
  })

  it('戻せるようになる前に残したゲームも、続きから遊べる', () => {
    const old = { values: VALUES, score: 400, continued: false }
    expect(parseGame(JSON.stringify(old), 4)).toMatchObject({ score: 400, seed: 400, undos: 0, history: [] })
  })
})

describe('使えない値は、保存がないのと同じに扱う', () => {
  const saved = (changes: object) => JSON.stringify({ values: VALUES, score: 0, continued: false, ...changes })

  it('正しい値は読める', () => {
    expect(parseGame(saved({}), 4)).not.toBeNull()
  })

  it.each([
    ['保存がない', null],
    ['JSONではない', '{'],
    ['中身がない', 'null'],
    ['マスの数が違う', saved({ values: [2, 4] })],
    ['数字が1つもない', saved({ values: VALUES.map(() => 0) })],
    ['盤面に出ない数字', saved({ values: [3, ...VALUES.slice(1)] })],
    ['大きすぎる数字', saved({ values: [262144, ...VALUES.slice(1)] })],
    ['文字の数字', saved({ values: ['2', ...VALUES.slice(1)] })],
    ['得点が負', saved({ score: -4 })],
    ['得点がない', saved({ score: undefined })],
    ['続けているかがない', saved({ continued: undefined })],
  ])('%s', (_, value) => {
    expect(parseGame(value, 4)).toBeNull()
  })
})
