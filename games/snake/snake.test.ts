import { describe, expect, it } from 'vitest'
import { BOARD, createSnake, flipSnake, hitsBody, isOutside, stepSnake, turnSnake } from './snake.ts'
import type { Direction, Snake } from './snake.ts'

const turn = (snake: Snake, ...directions: Direction[]) => directions.reduce(turnSnake, snake)
const start = createSnake()
const { x, y } = start.cells[0]

describe('進む', () => {
  it('頭が1マス進み、体は頭の通ったマスをたどる。長さは変わらない', () => {
    const next = stepSnake(start)
    expect(next.cells[0]).toEqual({ x: x + 1, y })
    expect(next.cells.slice(1)).toEqual(start.cells.slice(0, -1))
  })

  it('4つの向きへ進める', () => {
    expect(stepSnake(turn(start, 'up')).cells[0]).toEqual({ x, y: y - 1 })
    expect(stepSnake(turn(start, 'down')).cells[0]).toEqual({ x, y: y + 1 })
    const goingUp = stepSnake(turn(start, 'up'))
    expect(stepSnake(turn(goingUp, 'left')).cells[0]).toEqual({ x: x - 1, y: y - 1 })
    expect(stepSnake(turn(goingUp, 'right')).cells[0]).toEqual({ x: x + 1, y: y - 1 })
  })
})

describe('食べる', () => {
  const food = { x: x + 1, y }

  it('エサのマスへ進むと、しっぽが残って1マス伸びる', () => {
    expect(stepSnake(start, food).cells).toEqual([food, ...start.cells])
  })

  it('食べた次からは、伸びた長さのまま進む', () => {
    const next = stepSnake(stepSnake(start, food), { x: 0, y: 0 })
    expect(next.cells).toHaveLength(start.cells.length + 1)
  })
})

it('逆を向かせると、しっぽだったマスから反対へ進む', () => {
  const flipped = flipSnake(start)
  expect(flipped.cells[0]).toEqual(start.cells.at(-1))
  const next = stepSnake(flipped)
  expect(next.cells[0]).toEqual({ x: x - start.cells.length, y })
  expect(hitsBody(next)).toBe(false)
})

describe('曲がる', () => {
  it('真後ろへは曲がれない', () => {
    expect(turn(start, 'left')).toBe(start)
  })

  it('1マス進む間に続けて押しても、順番に1マスずつ曲がる', () => {
    const first = stepSnake(turn(start, 'up', 'left'))
    expect(first.cells[0]).toEqual({ x, y: y - 1 })
    expect(stepSnake(first).cells[0]).toEqual({ x: x - 1, y: y - 1 })
  })

  it('取っておいた操作に対しても、真後ろへは曲がれない', () => {
    expect(turn(start, 'up', 'down').turns).toEqual(['up'])
  })

  it('取っておくのは2つまで', () => {
    expect(turn(start, 'up', 'left', 'down').turns).toEqual(['up', 'left'])
  })
})

describe('自分の体', () => {
  /** 上、左、下と曲がり、小さく1周する。 */
  const loop = (snake: Snake) =>
    (['up', 'left', 'down'] as const).reduce((next, direction) => stepSnake(turn(next, direction)), snake)

  it('長さ5で小さく1周すると、体に当たる', () => {
    const longer = stepSnake(start, { x: x + 1, y })
    expect(hitsBody(longer)).toBe(false)
    expect(hitsBody(loop(longer))).toBe(true)
  })

  it('長さ4なら、しっぽが動いて空いたマスへ進めるので当たらない', () => {
    expect(loop(start).cells[0]).toEqual({ x: x - 1, y })
    expect(hitsBody(loop(start))).toBe(false)
  })
})

it('盤面の端のマスまでは進め、その先で外に出たと判定する', () => {
  let snake = start
  for (let i = x; i < BOARD.columns - 1; i++) snake = stepSnake(snake)
  expect(snake.cells[0].x).toBe(BOARD.columns - 1)
  expect(isOutside(snake)).toBe(false)
  expect(isOutside(stepSnake(snake))).toBe(true)
})
