import type { LifeBonus } from './lifeBonus.ts'

type Context = CanvasRenderingContext2D
type Look = {
  font: string
  text: string
  muted: string
  /** ボーナスの得点の色。 */
  accent: string
  /** 残りの数の見出し。 */
  label: string
  /** 残り1つぶんの得点。 */
  each: number
  /** 飛んでいる残りの絵。 */
  drawLife: (x: number, y: number) => void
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

/** 右上から曲がりながら飛んでくる位置。 */
function flightAt(progress: number): { x: number; y: number } {
  const t = progress * progress * (3 - 2 * progress)
  const via = { x: WIDTH - 40, y: 300 }
  const mix = (a: number, b: number, c: number) => (1 - t) ** 2 * a + 2 * (1 - t) * t * b + t * t * c
  return { x: mix(FROM.x, via.x, BONUS_SPOT.x), y: mix(FROM.y, via.y, BONUS_SPOT.y - 14) }
}

/** 残りを得点に変えるところ。score は数え上げている途中の得点。 */
export function drawLifeBonus(context: Context, bonus: LifeBonus, score: number, look: Look) {
  const { part, seconds, flights, arrived, counted, sinceArrival } = bonus
  const { font, text, muted, accent, label, each, drawLife, still } = look
  write(context, '得点', CENTER, 262, `600 18px ${font}`, muted)
  write(context, String(score), CENTER, 328, `800 64px ${font}`, text)

  const pop = part === 'total' && !still ? Math.max(1 - seconds / 0.35, 0) : 0
  write(context, label, CENTER, 388, `600 18px ${font}`, muted)
  if (arrived > 0) {
    const size = part === 'total' ? 60 : 44
    writeScaled(context, `+${counted}`, BONUS_SPOT.x, BONUS_SPOT.y + 8, `800 ${size}px ${font}`, accent, 1 + pop * 0.5)
  }
  if (part === 'bonus' && arrived > 0) {
    write(context, `${each} × ${arrived}`, CENTER, 486, `600 20px ${font}`, text)
  }
  const popup = 1 - sinceArrival / POPUP_SECONDS
  // 合計は大きく出すので、重ならないように消す
  if (part === 'bonus' && popup > 0) {
    context.globalAlpha = Math.min(popup * 2, 1)
    write(context, `+${each}`, BONUS_SPOT.x + 130, BONUS_SPOT.y - (still ? 0 : (1 - popup) * 24), `700 18px ${font}`, text)
  }
  if (!still) {
    for (const progress of flights) {
      // 尾を引かせる
      for (const [back, alpha] of [[0.12, 0.2], [0.06, 0.45], [0, 1]]) {
        const { x, y } = flightAt(Math.max(progress - back, 0))
        context.globalAlpha = alpha
        drawLife(x, y)
      }
    }
  }
  context.globalAlpha = 1
}
