import { describe, expect, it } from 'vitest'
import type { Ball } from './ball.ts'
import { BLOCK } from './blocks.ts'
import { createEnemy } from './enemy.ts'
import { advance, createGame, press } from './game.ts'
import type { Game } from './game.ts'
import { ITEM } from './item.ts'
import { FIELD, PADDLE } from './paddle.ts'
import { STAGES } from './stages.ts'

type Changes = Partial<Omit<Game, 'balls'>> & { ball?: Ball; combo?: number }
const playing = ({ ball = still, combo = 0, ...changes }: Changes): Game => ({
  ...createGame(),
  phase: 'playing',
  balls: [{ ...ball, combo }],
  ...changes,
})
const eventsOf = (game: Game) => advance(game, 0, 0.05).events
const typesOf = (game: Game) => eventsOf(game).map(({ type }) => type)

const block = createGame().blocks.at(-1)!
const hitting = { x: block.x + BLOCK.width / 2, y: block.y + BLOCK.height + 15, vx: 0, vy: -400 }
const falling = { x: 20, y: FIELD.height + 5, vx: 0, vy: 400 }
const still = { x: 20, y: 400, vx: 0, vy: 0 }

describe('起きたこと', () => {
  it('何も起きなければ空になる', () => {
    expect(eventsOf(createGame())).toEqual([])
    expect(eventsOf(playing({ ball: still }))).toEqual([])
  })

  it('発射', () => {
    const game = createGame()
    expect(press(game, 0).events).toEqual([{ type: 'launch' }])
  })

  it('壊したブロックが分かる', () => {
    expect(eventsOf(playing({ ball: hitting }))).toEqual([{ type: 'break', block, combo: 1 }])
  })

  it('続けて壊すと、2つ目からコンボになる', () => {
    expect(eventsOf(playing({ ball: hitting, combo: 1 }))).toEqual([{ type: 'break', block, combo: 2 }, { type: 'combo', combo: 2 }])
  })

  it('ブロックの上に落ちて跳ね返ったときは、バーの音にしない', () => {
    const above = { x: hitting.x, y: block.y - 15, vx: 0, vy: 400 }
    expect(typesOf(playing({ blocks: [block, createGame().blocks[0]], ball: above }))).toEqual(['break'])
  })

  it('バーで跳ね返したとき', () => {
    const ball = { x: FIELD.width / 2, y: PADDLE.y - 15, vx: 0, vy: 400 }
    expect(typesOf(playing({ ball }))).toEqual(['bounce'])
  })

  it('上の壁で跳ね返っても、バーの音にしない', () => {
    expect(typesOf(playing({ ball: { x: 240, y: 15, vx: 0, vy: -400 } }))).toEqual([])
  })

  it('アイテムを取ったとき。伸びている間に取っても分かる', () => {
    const items = [{ x: createGame().paddle.x, y: PADDLE.y - ITEM.height - 1, kind: 'wide' as const }]
    expect(typesOf(playing({ ball: still, items }))).toEqual(['catch'])
    expect(typesOf(playing({ ball: still, items, wideSeconds: 5 }))).toEqual(['catch'])
  })

  it('ボールが2つのうち1つだけ落ちても、残り数は減らない', () => {
    const game = { ...playing({}), balls: [{ ...falling, combo: 0 }, { ...still, combo: 0 }] }
    expect(typesOf(game)).toEqual([])
    expect(advance(game, 0, 0.05)).toMatchObject({ phase: 'playing', lives: game.lives, balls: [{ x: still.x }] })
  })

  it('動く壁で跳ね返したときは、バーの音にしない', () => {
    const walls = [{ x: 200, y: 296, vx: 0 }]
    expect(typesOf(playing({ walls, ball: { x: 250, y: 280, vx: 0, vy: 400 } }))).toEqual(['wall'])
    expect(typesOf(playing({ walls, ball: { x: 250, y: 15, vx: 0, vy: -400 } }))).toEqual([])
    expect(typesOf(playing({ walls, ball: { x: 240, y: PADDLE.y - 15, vx: 0, vy: 400 } }))).toEqual(['bounce'])
  })

  it('敵を倒したときと、敵の弾に当たったとき', () => {
    const enemy = { ...createEnemy(), x: 200 }
    const ball = { x: 224, y: enemy.y - 15, vx: 0, vy: 400 }
    expect(typesOf(playing({ enemy, ball }))).toEqual(['defeat'])
    const shots = [{ x: createGame().paddle.x + 10, y: PADDLE.y - 19 }]
    expect(typesOf(playing({ ball: still, shots }))).toEqual(['shrink'])
  })

  it('ボールを落としたときと、最後の1つを落としたとき', () => {
    expect(typesOf(playing({ ball: falling }))).toEqual(['lost'])
    expect(typesOf(playing({ ball: falling, lives: 1 }))).toEqual(['over'])
  })

  it('面を消し終えたときと、全部の面を消し終えたとき', () => {
    expect(typesOf(playing({ ball: hitting, blocks: [block] }))).toEqual(['break', 'cleared'])
    const stage = STAGES.length - 1
    expect(typesOf(playing({ ball: hitting, blocks: [block], stage }))).toEqual(['break', 'completed'])
  })
})
