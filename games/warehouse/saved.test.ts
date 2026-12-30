import { describe, expect, it } from 'vitest'
import type { Direction } from '../../src/swipe.ts'
import { createGame, play, replay, undo } from './game.ts'
import { parseLevel } from './rules.ts'
import { formatMoves, resume } from './saved.ts'

const level = parseLevel(['#######', '#     #', '#@$  .#', '#     #', '#######'])
const moves: Direction[] = ['up', 'down', 'right']
const game = replay(level, moves)!

describe('遊ぶ', () => {
  it('動くたびに操作が増え、動けないときは null になる', () => {
    expect(play(createGame(level), 'up')?.moves).toEqual(['up'])
    expect(play(createGame(level), 'left')).toBeNull()
  })

  it('クリアしたあとは動けない', () => {
    const cleared = replay(level, ['right', 'right', 'right'])!
    expect(play(cleared, 'left')).toBeNull()
    expect(replay(level, ['right', 'right', 'right', 'left'])).toBeNull()
  })

  it('1手ずつ、最初まで戻せる', () => {
    const before = undo(game)!
    expect(before).toEqual(replay(level, ['up', 'down']))
    expect(undo(undo(before)!)).toEqual(createGame(level))
    expect(undo(createGame(level))).toBeNull()
  })
})

describe('続きから遊ぶ', () => {
  it('保存した操作から、同じところに戻る', () => {
    expect(formatMoves(game)).toBe('udr')
    expect(resume(level, 'udr')).toEqual(game)
  })

  it.each([null, '', 'x', 'l', 'rrrr', '{"a":1}'])('%j なら、はじめから', (saved) => {
    expect(resume(level, saved)).toEqual(createGame(level))
  })
})
