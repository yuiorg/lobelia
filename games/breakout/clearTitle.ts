/** 1文字ずつ色を変える。ブロックの段の色にそろえる。 */
const COLORS = ['#d6337f', '#d9691b', '#c98a06', '#4f8a1d', '#14857e', '#2f6fc4', '#6a5acd']

/** 1文字が出てくる秒数と、次の文字が出るまでの秒数。 */
const POP_SECONDS = 0.35
const NEXT_SECONDS = 0.06

/** index 番目の文字の大きさ。クリアして seconds 秒たつまでに、0 から少し大きくなりすぎて 1 に落ち着く。 */
export function letterScale(seconds: number, index: number): number {
  const progress = Math.min(Math.max((seconds - index * NEXT_SECONDS) / POP_SECONDS, 0), 1)
  const rest = progress - 1
  return 1 + 2.7 * rest ** 3 + 1.7 * rest ** 2
}

/** クリアを知らせる大きな文字。1文字ずつ弾んで出て、そのあとは波のようにゆれる。(x, y) は中央の下。 */
export function drawClearTitle(
  context: CanvasRenderingContext2D,
  text: string,
  { x, y, size, font, seconds, still }: { x: number; y: number; size: number; font: string; seconds: number; still: boolean },
) {
  context.save()
  context.font = `900 ${size}px ${font}`
  context.textAlign = 'center'
  context.lineJoin = 'round'
  context.lineWidth = size / 6
  context.strokeStyle = '#fff'
  const letters = Array.from(text)
  const widths = letters.map((letter) => context.measureText(letter).width)
  let left = x - widths.reduce((sum, width) => sum + width, 0) / 2
  letters.forEach((letter, i) => {
    const scale = still ? 1 : letterScale(seconds, i)
    const wave = still ? 0 : Math.sin(seconds * 4 - i * 0.7) * size * 0.05
    context.save()
    context.translate(left + widths[i] / 2, y - size * 0.35 + wave)
    context.scale(scale, scale)
    context.fillStyle = COLORS[i % COLORS.length]
    context.strokeText(letter, 0, size * 0.35)
    context.fillText(letter, 0, size * 0.35)
    context.restore()
    left += widths[i]
  })
  context.restore()
}
