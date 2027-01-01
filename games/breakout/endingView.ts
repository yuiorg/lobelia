import { drawIcon } from '../../src/icons.ts'
import { RECORD_COUNT, scoreOf } from '../../src/records.ts'
import type { Records } from '../../src/records.ts'
import { drawClearTitle } from './clearTitle.ts'
import type { Ending } from './ending.ts'
import { rankText } from './ending.ts'
import { BONUS_PER_LIFE } from './game.ts'
import { FIELD } from './paddle.ts'

type Context = CanvasRenderingContext2D
type Look = { font: string; ballColor: string; text: string; muted: string; still: boolean }

export type Result = { cleared: boolean; score: number; records: Records; rank: number }

const CENTER = FIELD.width / 2
const BONUS_COLOR = '#c2501a'
const GOLD = '#a36d00'

/** ボールが飛び立つ所（右上の残りの数）と、着く所。 */
const FROM = { x: FIELD.width - 23, y: 27 }
export const BONUS_SPOT = { x: CENTER, y: 440 } as const

const MEDALS = ['#d9a21b', '#8f9bb0', '#b9743c']
const ROW = { left: 72, width: FIELD.width - 144, top: 352, height: 46, gap: 8 } as const

function write(context: Context, text: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = 'center') {
  context.font = font
  context.fillStyle = color
  context.textAlign = align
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
  const via = { x: FIELD.width - 40, y: 300 }
  const mix = (a: number, b: number, c: number) => (1 - t) ** 2 * a + 2 * (1 - t) * t * b + t * t * c
  return { x: mix(FROM.x, via.x, BONUS_SPOT.x), y: mix(FROM.y, via.y, BONUS_SPOT.y - 14) }
}

/** 残ったボールを得点に変えるところ。score は数え上げている途中の得点。 */
export function drawBonus(context: Context, ending: Ending, score: number, { font, ballColor, text, muted, still }: Look) {
  const { part, seconds, flights, arrived, counted } = ending
  write(context, '得点', CENTER, 262, `600 18px ${font}`, muted)
  write(context, String(score), CENTER, 328, `800 64px ${font}`, text)

  const pop = part === 'total' && !still ? Math.max(1 - seconds / 0.35, 0) : 0
  write(context, '残りのボール', CENTER, 388, `600 18px ${font}`, muted)
  if (arrived > 0) {
    const size = part === 'total' ? 60 : 44
    writeScaled(context, `+${counted}`, BONUS_SPOT.x, BONUS_SPOT.y + 8, `800 ${size}px ${font}`, BONUS_COLOR, 1 + pop * 0.5)
  }
  if (part === 'bonus' && arrived > 0) {
    write(context, `${BONUS_PER_LIFE} × ${arrived}`, CENTER, 486, `600 20px ${font}`, text)
  }
  if (still) return
  context.fillStyle = ballColor
  for (const progress of flights) {
    // 尾を引かせる
    for (const [back, alpha] of [[0.12, 0.2], [0.06, 0.45], [0, 1]]) {
      const { x, y } = flightAt(Math.max(progress - back, 0))
      context.globalAlpha = alpha
      context.beginPath()
      context.arc(x, y, 9, 0, Math.PI * 2)
      context.fill()
    }
  }
  context.globalAlpha = 1
}

/** 今回の得点と、最高得点の順位。次へ進むまで出しておく。 */
export function drawResult(context: Context, seconds: number, { cleared, score, records, rank }: Result, { font, text, muted, still }: Look) {
  if (cleared) drawClearTitle(context, '全面クリア！', { x: CENTER, y: 126, size: 46, font, seconds: seconds + 1, still })
  else write(context, 'ゲームオーバー', CENTER, 124, `800 34px ${font}`, text)

  write(context, '今回の得点', CENTER, 172, `600 16px ${font}`, muted)
  write(context, String(score), CENTER, 236, `800 68px ${font}`, text)
  const message = rankText(records, rank, score)
  if (rank < 0) write(context, message, CENTER, 276, `600 20px ${font}`, muted)
  else {
    const pulse = still ? 1 : 1 + Math.sin(seconds * 5) * 0.04
    writeScaled(context, message, CENTER, 280, `800 ${rank === 0 ? 32 : 24}px ${font}`, GOLD, pulse)
  }

  drawIcon(context, 'crown', CENTER - 48, 327, GOLD, 0.7)
  write(context, '最高得点', CENTER + 10, 333, `700 17px ${font}`, text)
  for (let i = 0; i < RECORD_COUNT; i++) {
    // 1位から順に、下から浮かび上がらせる
    const shown = still ? 1 : Math.min(Math.max((seconds - i * 0.12) / 0.25, 0), 1)
    const top = ROW.top + i * (ROW.height + ROW.gap) + (1 - shown) * 16
    context.globalAlpha = shown
    drawRow(context, i, top, records.best[i] === undefined ? null : scoreOf(records.best[i]), i === rank, { font, text, muted })
  }
  context.globalAlpha = 1
}

function drawRow(
  context: Context,
  place: number,
  top: number,
  score: number | null,
  current: boolean,
  { font, text, muted }: Pick<Look, 'font' | 'text' | 'muted'>,
) {
  const middle = top + ROW.height / 2
  context.beginPath()
  context.roundRect(ROW.left, top, ROW.width, ROW.height, 12)
  context.fillStyle = current ? '#fff1c2' : '#f1f5fb'
  context.fill()
  if (current) {
    context.lineWidth = 3
    context.strokeStyle = MEDALS[0]
    context.stroke()
  }
  context.beginPath()
  context.arc(ROW.left + 27, middle, 15, 0, Math.PI * 2)
  context.fillStyle = MEDALS[place]
  context.fill()
  write(context, String(place + 1), ROW.left + 27, middle + 6, `800 17px ${font}`, '#fff')
  if (current) write(context, '今回', ROW.left + 54, middle + 6, `700 17px ${font}`, GOLD, 'left')
  const color = score === null ? muted : text
  write(context, score === null ? '-' : String(score), ROW.left + ROW.width - 20, middle + 8, `700 24px ${font}`, color, 'right')
}
