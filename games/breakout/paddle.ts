/** ゲーム内の座標の大きさ。表示の大きさが変わっても、この座標で計算する。 */
export const FIELD = { width: 480, height: 640 } as const

export const PADDLE = { width: 96, wideWidth: 144, narrowWidth: 64, height: 14, y: 584, speed: 560 } as const

/** x は左端。 */
export type Paddle = { x: number; width: number }

/** -1: 左、0: 止まる、1: 右 */
export type Direction = -1 | 0 | 1

/** バーを x へ動かす。画面からははみ出さない。 */
function paddleAt({ width }: Paddle, x: number): Paddle {
  return { x: Math.min(Math.max(x, 0), FIELD.width - width), width }
}

/** 中央の位置を変えずに、長さを変える。端にいるときは、はみ出さないようにずらす。 */
export function resizePaddle(paddle: Paddle, width: number): Paddle {
  return paddleAt({ ...paddle, width }, paddle.x + (paddle.width - width) / 2)
}

/** キー操作。経過秒数に合わせて動かすので、画面の更新頻度が違っても速さは同じになる。 */
export function movePaddle(paddle: Paddle, direction: Direction, seconds: number): Paddle {
  return paddleAt(paddle, paddle.x + direction * PADDLE.speed * seconds)
}

/** マウス操作。バーの中央を pointerX に合わせる。 */
export function centerPaddle(paddle: Paddle, pointerX: number): Paddle {
  return paddleAt(paddle, pointerX - paddle.width / 2)
}

/** 指の動きに対する、バーの動きの倍率。少し大きくして、親指だけでも端まで届くようにする。 */
const DRAG_RATE = 1.2

/**
 * 指操作。指の位置に合わせるのではなく、指が動いた分だけ動かす。
 * どこに指を置いてもバーが飛ばず、指でバーが隠れない場所から操作できる。
 */
export function dragPaddle(paddle: Paddle, deltaX: number): Paddle {
  return paddleAt(paddle, paddle.x + deltaX * DRAG_RATE)
}

/** 左右を同時に押している間は止まる。 */
export function directionFromKeys(left: boolean, right: boolean): Direction {
  if (left === right) return 0
  return left ? -1 : 1
}
