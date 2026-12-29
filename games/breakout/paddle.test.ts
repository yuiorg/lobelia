import { describe, expect, it } from 'vitest'
import { FIELD, PADDLE, directionFromKeys, dragPaddle, movePaddle, paddleXFromPointer } from './paddle.ts'

const rightEnd = FIELD.width - PADDLE.width

describe('movePaddle', () => {
  it('押した向きへ、経過時間の分だけ動く', () => {
    expect(movePaddle(200, 1, 0.1)).toBeCloseTo(200 + PADDLE.speed * 0.1)
    expect(movePaddle(200, -1, 0.1)).toBeCloseTo(200 - PADDLE.speed * 0.1)
    expect(movePaddle(200, 0, 0.1)).toBe(200)
  })

  it('画面の更新頻度が違っても、同じ時間で同じ距離を動く', () => {
    const run = (fps: number) => {
      let x = 0
      for (let i = 0; i < fps / 2; i++) x = movePaddle(x, 1, 1 / fps)
      return x
    }
    expect(run(60)).toBeCloseTo(run(144))
  })

  it('左右の端で止まる', () => {
    expect(movePaddle(5, -1, 1)).toBe(0)
    expect(movePaddle(rightEnd - 5, 1, 1)).toBe(rightEnd)
  })
})

describe('paddleXFromPointer', () => {
  it('バーの中央をマウスの位置に合わせ、端でははみ出さない', () => {
    expect(paddleXFromPointer(240)).toBe(240 - PADDLE.width / 2)
    expect(paddleXFromPointer(0)).toBe(0)
    expect(paddleXFromPointer(FIELD.width)).toBe(rightEnd)
  })
})

describe('dragPaddle', () => {
  it('指が動いた向きへ動き、動かなければ止まったままになる', () => {
    expect(dragPaddle(200, 0)).toBe(200)
    expect(dragPaddle(200, 30)).toBeGreaterThanOrEqual(230)
    expect(dragPaddle(200, -30)).toBeLessThanOrEqual(170)
  })

  it('端まで行ったあとは、指を戻すとすぐに戻る', () => {
    const atEnd = dragPaddle(rightEnd - 10, 200)
    expect(atEnd).toBe(rightEnd)
    expect(dragPaddle(atEnd, -10)).toBeLessThan(rightEnd)
  })
})

describe('directionFromKeys', () => {
  it('左右の同時押しでは止まる', () => {
    expect(directionFromKeys(true, false)).toBe(-1)
    expect(directionFromKeys(false, true)).toBe(1)
    expect(directionFromKeys(true, true)).toBe(0)
    expect(directionFromKeys(false, false)).toBe(0)
  })
})
