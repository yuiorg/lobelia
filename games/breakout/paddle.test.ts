import { describe, expect, it } from 'vitest'
import { FIELD, PADDLE, centerPaddle, directionFromKeys, dragPaddle, movePaddle, resizePaddle } from './paddle.ts'

const rightEnd = FIELD.width - PADDLE.width
const at = (x: number) => ({ x, width: PADDLE.width })

describe('movePaddle', () => {
  it('押した向きへ、経過時間の分だけ動く', () => {
    expect(movePaddle(at(200), 1, 0.1).x).toBeCloseTo(200 + PADDLE.speed * 0.1)
    expect(movePaddle(at(200), -1, 0.1).x).toBeCloseTo(200 - PADDLE.speed * 0.1)
    expect(movePaddle(at(200), 0, 0.1).x).toBe(200)
  })

  it('画面の更新頻度が違っても、同じ時間で同じ距離を動く', () => {
    const run = (fps: number) => {
      let x = 0
      for (let i = 0; i < fps / 2; i++) x = movePaddle(at(x), 1, 1 / fps).x
      return x
    }
    expect(run(60)).toBeCloseTo(run(144))
  })

  it('左右の端で止まる', () => {
    expect(movePaddle(at(5), -1, 1).x).toBe(0)
    expect(movePaddle(at(rightEnd - 5), 1, 1).x).toBe(rightEnd)
  })
})

describe('centerPaddle', () => {
  it('バーの中央をマウスの位置に合わせ、端でははみ出さない', () => {
    expect(centerPaddle(at(0), 240).x).toBe(240 - PADDLE.width / 2)
    expect(centerPaddle(at(0), 0).x).toBe(0)
    expect(centerPaddle(at(0), FIELD.width).x).toBe(rightEnd)
  })
})

describe('dragPaddle', () => {
  it('指が動いた向きへ動き、動かなければ止まったままになる', () => {
    expect(dragPaddle(at(200), 0).x).toBe(200)
    expect(dragPaddle(at(200), 30).x).toBeGreaterThanOrEqual(230)
    expect(dragPaddle(at(200), -30).x).toBeLessThanOrEqual(170)
  })

  it('端まで行ったあとは、指を戻すとすぐに戻る', () => {
    const atEnd = dragPaddle(at(rightEnd - 10), 200).x
    expect(atEnd).toBe(rightEnd)
    expect(dragPaddle(at(atEnd), -10).x).toBeLessThan(rightEnd)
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

describe('resizePaddle', () => {
  it('中央の位置を変えずに伸びる', () => {
    expect(resizePaddle(at(200), PADDLE.width + 40)).toEqual({ x: 180, width: PADDLE.width + 40 })
  })

  it('端で伸びても、画面からはみ出さない', () => {
    expect(resizePaddle(at(0), PADDLE.wideWidth).x).toBe(0)
    expect(resizePaddle(at(rightEnd), PADDLE.wideWidth).x).toBe(FIELD.width - PADDLE.wideWidth)
  })
})
