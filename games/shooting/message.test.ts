import { expect, it } from 'vitest'
import { STEP } from './field.ts'
import { createGame, step } from './game.ts'
import { messageFor, promptFor } from './message.ts'
import { STAGES } from './stages.ts'

/** ボスを出して倒し、その間に出た知らせを、出た順に集める。 */
function titlesAround(stage: number) {
  const game = createGame(stage)
  game.time = 1000
  const titles = new Set<string>()
  for (let seconds = 0; seconds < 9 && game.stage === stage; seconds += STEP) {
    step(game)
    if (game.boss && game.boss.age > 2.5) game.boss.hp = 0
    const message = messageFor(game.phase === 'completed' ? 'ended' : 'playing', game, 2)
    if (message?.title) titles.add(message.title)
  }
  return [...titles]
}

it('ボスの登場と撃破は、見ればわかるので知らせず、全面クリアだけを知らせる', () => {
  expect(titlesAround(0)).toEqual([])
  expect(titlesAround(STAGES.length - 1)).toEqual(['全面クリア！'])
})

it('次にする操作を、使っている道具に合わせて言葉で出し、動かしている間は消す', () => {
  expect([promptFor('ready', true, false), promptFor('ready', false, false)]).toEqual(['指で上下左右に動かす', 'クリックかスペースキーで開始'])
  expect([promptFor('paused', true, false), promptFor('paused', false, false)]).toEqual(['ここをタップして再開', 'クリックかスペースキーで再開'])
  expect([promptFor('playing', true, true), promptFor('playing', true, false)]).toEqual(['指で上下左右に動かす', ''])
})
