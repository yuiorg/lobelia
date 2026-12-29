export type Direction = 'up' | 'down' | 'left' | 'right'

/** この距離（画面上のpx）だけ指が動いたら、1回のスワイプとみなす。 */
export const SWIPE_DISTANCE = 24

/** 指の動いた量から向きを決める。まだ短ければ null。斜めのときは、大きく動いた方の向きにする。 */
export function swipeDirection(dx: number, dy: number): Direction | null {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_DISTANCE) return null
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left'
  return dy > 0 ? 'down' : 'up'
}
