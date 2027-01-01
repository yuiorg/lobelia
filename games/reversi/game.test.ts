import { describe, expect, it } from 'vitest'
import { createGame, play, replay, undo } from './game.ts'
import { BLACK, WHITE, count } from './rules.ts'
import { describeRecord, formatMatch, formatRecord, markRecord, parseMatch, parseRecord } from './saved.ts'

const gameOf = (moves: string) => parseMatch(`easy black ${moves}`)!.game
/** 8手目のあと、黒に置ける場所がなくなる対局。 */
const PASSED = 'e6f6g6g7d3h6h8f8'
/** 9手で白の石がなくなる、いちばん短い対局。 */
const SHORTEST = [44, 29, 20, 45, 38, 43, 52, 37, 34]

describe('対局', () => {
  it('黒から始まり、交互に置く', () => {
    const first = play(createGame(), 19)!
    expect(first).toMatchObject({ moves: [19], turn: WHITE, passed: false })
    expect(count(first.board, BLACK)).toBe(4)
    expect(play(createGame(), 0)).toBeNull()
  })

  it('相手に置ける場所がなければ、続けて置く', () => {
    expect(gameOf(PASSED)).toMatchObject({ turn: WHITE, passed: true })
  })

  it('どちらも置けなくなったら、マスが空いていても終わる', () => {
    const game = replay(SHORTEST)!
    expect(game).toMatchObject({ turn: null, passed: false })
    expect([count(game.board, BLACK), count(game.board, WHITE)]).toEqual([13, 0])
    expect(play(game, 0)).toBeNull()
  })

  it('自分が前に置く直前まで戻す', () => {
    const game = gameOf('d3c3c4')
    expect(undo(game, BLACK)).toEqual(gameOf('d3c3'))
    expect(undo(game, WHITE)).toEqual(gameOf('d3'))
    expect(undo(gameOf('d3'), WHITE)).toBeNull()
    expect(undo(createGame(), BLACK)).toBeNull()
    // パスをはさんでも、自分の番まで戻る
    expect(undo(gameOf(PASSED), BLACK)).toEqual(gameOf('e6f6g6g7d3h6'))
  })
})

describe('保存', () => {
  it('強さ、色、途中の対局に戻る', () => {
    const saved = 'hard white d3c3c4 2 4294967295'
    expect(formatMatch(parseMatch(saved)!)).toBe(saved)
    expect(formatMatch(parseMatch('hard white  2 7')!)).toBe('hard white  2 7')
  })

  it.each(['hard white d3', 'hard white d3 x', 'hard white d3 -1'])('%s は、戻した回数と種を 0 として読む', (saved) => {
    expect(parseMatch(saved)).toMatchObject({ undos: 0, seed: 0, game: { moves: [19] } })
  })

  it.each([null, '', 'hard', 'strong black d3', 'hard red d3', 'hard black d9', 'hard black d'])('%j は読まない', (saved) => {
    expect(parseMatch(saved)).toBeNull()
  })

  it.each(['e6f4e3f6g5d6e7f5c5', 'a1'])('終わった対局や、置けない手 %s は、はじめからにする', (moves) => {
    expect(parseMatch(`hard white ${moves} 3`)).toEqual({ level: 'hard', color: WHITE, game: createGame(), undos: 0, seed: 0 })
  })

  it('成績を読み書きし、壊れていたら 0 にする', () => {
    expect(formatRecord(parseRecord('3-1-2'))).toBe('3-1-2')
    expect(describeRecord(parseRecord('3-1-2'))).toBe('3勝1敗2分け')
    expect(describeRecord(parseRecord('0-1-0'))).toBe('0勝1敗')
    expect([markRecord(parseRecord('3-1-2')), markRecord(parseRecord('0-1-0')), markRecord(parseRecord(null))]).toEqual(['○3 ×1 △2', '○0 ×1', ''])
    for (const saved of [null, '3', '-1-0-0', 'a-b-c']) expect(describeRecord(parseRecord(saved))).toBe('')
  })
})
