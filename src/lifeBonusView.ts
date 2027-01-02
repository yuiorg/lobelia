import type { LifeBonus } from './lifeBonus.ts'

type Context = CanvasRenderingContext2D
type Point = { x: number; y: number }
type Look = {
  font: string
  text: string
  muted: string
  /** ボーナスの得点の色。 */
  accent: string
  /** 残りの数の見出し。 */
  label: string
  /** index 番目の残りの絵。 */
  drawLife: (x: number, y: number, index: number) => void
  /** index 番目の残りが飛び立つ所。なければ、右上の残りの数から。 */
  startOf?: (index: number) => Point | undefined
  /** 動きを減らす設定か。 */
  still: boolean
}

/** ゲームの画面の幅。この演出を使うゲームは、どれも同じ幅にしている。 */
const WIDTH = 480
const CENTER = WIDTH / 2
/** 1つぶんの得点が浮かんで消えるまでの秒数。 */
const POPUP_SECONDS = 0.8

/** 残りが飛び立つ所（右上の残りの数）と、着く所。 */
const FROM = { x: WIDTH - 23, y: 27 }
export const BONUS_SPOT = { x: CENTER, y: 440 } as const

function write(context: Context, text: string, x: number, y: number, font: string, color: string) {
  context.font = font
  context.fillStyle = color
  context.textAlign = 'center'
  context.fillText(text, x, y)
}

/** (x, y) を中央にして、scale 倍にして書く。 */
function writeScaled(context: Context, text: string, x: number, y: number, font: string, color: string, scale: number) {
  context.save()
  context.translate(x, y)
  context.scale(scale, scale)
  write(context, text, 0, 0, font, color)
  context.restore()
}

/** from から曲がりながら飛んでくる位置。 */
function flightAt(progress: number, from: Point): Point {
  const t = progress * progress * (3 - 2 * progress)
  const via = { x: WIDTH - 40, y: 300 }
  const mix = (a: number, b: number, c: number) => (1 - t) ** 2 * a + 2 * (1 - t) * t * b + t * t * c
  return { x: mix(from.x, via.x, BONUS_SPOT.x), y: mix(from.y, via.y, BONUS_SPOT.y - 14) }
}

/** 「3000 × 4 + 1000 × 2」のように、同じ得点をまとめた式。 */
const formulaOf = (gained: readonly number[]) =>
  [...new Set(gained)].map((value) => `${value} × ${gained.filter((other) => other === value).length}`).join(' + ')

/** 残りを得点に変えるところ。score は数え上げている途中の得点。 */
export function drawLifeBonus(context: Context, bonus: LifeBonus, score: number, look: Look) {
  const { part, seconds, flights, arrived, gained, counted, sinceArrival } = bonus
  const { font, text, muted, accent, label, drawLife, startOf, still } = look
  write(context, '得点', CENTER, 262, `600 18px ${font}`, muted)
  write(context, String(score), CENTER, 328, `800 64px ${font}`, text)

  const pop = part === 'total' && !still ? Math.max(1 - seconds / 0.35, 0) : 0
  write(context, label, CENTER, 388, `600 18px ${font}`, muted)
  if (arrived > 0) {
    const size = part === 'total' ? 60 : 44
    writeScaled(context, `+${counted}`, BONUS_SPOT.x, BONUS_SPOT.y + 8, `800 ${size}px ${font}`, accent, 1 + pop * 0.5)
  }
  if (part === 'bonus' && arrived > 0) {
    write(context, formulaOf(gained), CENTER, 486, `600 20px ${font}`, text)
  }
  const popup = 1 - sinceArrival / POPUP_SECONDS
  // 合計は大きく出すので、重ならないように消す
  if (part === 'bonus' && popup > 0) {
    context.globalAlpha = Math.min(popup * 2, 1)
    write(context, `+${gained.at(-1)}`, BONUS_SPOT.x + 130, BONUS_SPOT.y - (still ? 0 : (1 - popup) * 24), `700 18px ${font}`, text)
  }
  if (!still) {
    for (const { index, progress } of flights) {
      // 尾を引かせる
      for (const [back, alpha] of [[0.12, 0.2], [0.06, 0.45], [0, 1]]) {
        const { x, y } = flightAt(Math.max(progress - back, 0), startOf?.(index) ?? FROM)
        context.globalAlpha = alpha
        drawLife(x, y, index)
      }
    }
  }
  context.globalAlpha = 1
}
