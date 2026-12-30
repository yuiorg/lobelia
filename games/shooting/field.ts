/** 画面の座標。表示の大きさが変わっても、この座標で動かして描く。 */
export const FIELD = { width: 480, height: 720 }

/** 1回に進める秒数。どの端末でも同じ動きになるように、いつもこの長さで進める。 */
export const STEP = 1 / 60

export type Point = { x: number; y: number }

/** 位置と、1秒に進む距離。 */
export type Moving = Point & { vx: number; vy: number }

/** 1回分進める。 */
export function move(thing: Moving) {
  thing.x += thing.vx * STEP
  thing.y += thing.vy * STEP
}

/** 中心どうしの距離が distance より近いか。 */
export function isNear(a: Point, b: Point, distance: number): boolean {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2 < distance ** 2
}

/** 画面の外へ margin より離れたか。 */
export function isOutside({ x, y }: Point, margin: number): boolean {
  return x < -margin || x > FIELD.width + margin || y < -margin || y > FIELD.height + margin
}
