/** ゲーム内の座標の大きさ。表示の大きさが変わっても、この座標で計算する。 */
export const FIELD = { width: 480, height: 640 } as const

export const PADDLE = { width: 96, height: 14, y: 584, speed: 560 } as const

/** -1: 左、0: 止まる、1: 右 */
export type Direction = -1 | 0 | 1

/** バーの左端の x を、画面からはみ出さない範囲に収める。 */
export function clampPaddleX(x: number): number {
  return Math.min(Math.max(x, 0), FIELD.width - PADDLE.width)
}

/** キー操作。経過秒数に合わせて動かすので、画面の更新頻度が違っても速さは同じになる。 */
export function movePaddle(x: number, direction: Direction, seconds: number): number {
  return clampPaddleX(x + direction * PADDLE.speed * seconds)
}

/** マウス操作。バーの中央を pointerX に合わせる。 */
export function paddleXFromPointer(pointerX: number): number {
  return clampPaddleX(pointerX - PADDLE.width / 2)
}

/** 指の動きに対する、バーの動きの倍率。少し大きくして、親指だけでも端まで届くようにする。 */
const DRAG_RATE = 1.2

/**
 * 指操作。指の位置に合わせるのではなく、指が動いた分だけ動かす。
 * どこに指を置いてもバーが飛ばず、指でバーが隠れない場所から操作できる。
 */
export function dragPaddle(x: number, deltaX: number): number {
  return clampPaddleX(x + deltaX * DRAG_RATE)
}

/** 左右を同時に押している間は止まる。 */
export function directionFromKeys(left: boolean, right: boolean): Direction {
  if (left === right) return 0
  return left ? -1 : 1
}
