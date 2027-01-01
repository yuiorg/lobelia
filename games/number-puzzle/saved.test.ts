import { describe, expect, it } from 'vitest'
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
  }
  expect(parseGame(formatGame(game), 4)).toEqual(game)
  expect(parseGame(formatGame({ ...game, before: 500 }), 4)).toEqual({ ...game, before: 500 })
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
