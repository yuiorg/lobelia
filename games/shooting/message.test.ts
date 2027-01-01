import { expect, it } from 'vitest'
import { STEP } from './field.ts'
import { createGame, step } from './game.ts'
import type { Game } from './game.ts'
import { messageFor } from './message.ts'
import { STAGES } from './stages.ts'

const messageOf = (game: Game, endedFor = 0) => {
  const state = game.phase === 'completed' || game.phase === 'over' ? 'ended' : 'playing'
  return messageFor({ state, game, endedFor, best: 0, isNewBest: false, usesTouch: true })
}

/** ボスを出して倒し、それぞれの場面で出た知らせを、出た順に集める。 */
function titlesAround(stage: number) {
  const game = createGame('normal', stage)
  game.time = 1000
  const titles = new Set<string>()
  for (let seconds = 0; seconds < 9 && game.stage === stage; seconds += STEP) {
    step(game)
    if (game.boss && game.boss.age > 2.5) game.boss.hp = 0
    const message = messageOf(game, 2)
    if (message) titles.add([message.title, message.note].filter(Boolean).join(' '))
  }
  return [...titles]
}

it('ボスが来たときと倒したときに、何が起きたかを言葉で知らせる', () => {
  expect(titlesAround(0)).toEqual(['ボスが来た！', 'ボスを倒した！ 次は2面'])
  expect(titlesAround(STAGES.length - 1)).toEqual(['ボスが来た！', '全面クリア！'])
})

it('次にする操作を、使っている道具に合わせて言葉で出す', () => {
  const at = (state: 'ready' | 'paused', usesTouch: boolean) =>
    messageFor({ state, game: createGame('normal'), endedFor: 0, best: 0, isNewBest: false, usesTouch })?.prompt
  expect([at('ready', true), at('ready', false), at('paused', true)]).toEqual(['タップでスタート', 'クリックでスタート', 'タップで再開'])
})
