import { FIELD } from './field.ts'

/** 面ごとの、空の上と下の色。 */
export const SKIES = [
  ['#16244a', '#2f568f'],
  ['#2b2320', '#5a4436'],
  ['#2a1b4a', '#523a78'],
  ['#0f2a33', '#1d5560'],
  ['#2c0f1f', '#6b2438'],
]

/** 流れる星。位置は決まった計算で散らす。 */
const STARS = Array.from({ length: 50 }, (_, i) => ({
  x: (i * 197.3) % FIELD.width,
  y: (i * 311.7) % FIELD.height,
  depth: 1 + (i % 3),
}))

type Context = CanvasRenderingContext2D
type Mark = { x: number; y: number; i: number }

/** 上から下へ流れ、下へ消えたらまた上から現れる、count 個の目印。size は、はみ出しても見える大きさ。 */
function flowing(count: number, scroll: number, size: number): Mark[] {
  const length = FIELD.height + size * 2
  return Array.from({ length: count }, (_, i) => ({
    i,
    x: (i * 173.7 + 60) % FIELD.width,
    y: ((i * length) / count + scroll) % length - size,
  }))
}

/** 1面: 雲 */
function clouds(context: Context, scroll: number) {
  context.fillStyle = 'rgb(255 255 255 / 0.09)'
  for (const { x, y } of flowing(5, scroll * 45, 60)) {
    context.beginPath()
    for (const [dx, dy, r] of [[-48, 8, 26], [-14, -8, 38], [28, 0, 32], [58, 12, 20]]) {
      context.moveTo(x + dx + r, y + dy)
      context.arc(x + dx, y + dy, r, 0, Math.PI * 2)
    }
    context.fill()
  }
}

/** 2面: 遠くに浮かぶ岩 */
function belt(context: Context, scroll: number) {
  for (const { x, y, i } of flowing(9, scroll * 40, 70)) {
    const radius = 22 + ((i * 17) % 40)
    context.fillStyle = i % 2 ? 'rgb(255 226 196 / 0.07)' : 'rgb(0 0 0 / 0.16)'
    context.beginPath()
    for (let corner = 0; corner < 9; corner++) {
      const angle = (corner * Math.PI * 2) / 9 + i
      const reach = radius * (0.8 + ((corner * 7 + i * 3) % 5) * 0.08)
      context.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach)
    }
    context.fill()
  }
}

/** 3面: 要塞の外壁のような六角形の板 */
function plates(context: Context, scroll: number) {
  const [side, rowHeight] = [60, 90]
  const shift = (scroll * 45) % (rowHeight * 2)
  context.strokeStyle = 'rgb(217 165 242 / 0.13)'
  context.lineWidth = 2
  for (let row = -3; row * rowHeight < FIELD.height; row++) {
    for (let column = 0; column < 6; column++) {
      const x = column * side * Math.sqrt(3) + (row & 1 ? (side * Math.sqrt(3)) / 2 : 0)
      const y = row * rowHeight + shift + 60
      context.beginPath()
      for (let corner = 0; corner < 6; corner++) {
        const angle = (corner * Math.PI) / 3 + Math.PI / 6
        context.lineTo(x + Math.cos(angle) * side * 0.92, y + Math.sin(angle) * side * 0.92)
      }
      context.closePath()
      context.stroke()
    }
  }
}

/** 4面: 基地の通路。両側の壁と、床の継ぎ目が流れる */
function corridor(context: Context, scroll: number) {
  const gap = 120
  const shift = (scroll * 70) % gap
  for (let y = shift - gap; y < FIELD.height; y += gap) {
    context.fillStyle = 'rgb(143 240 255 / 0.1)'
    context.fillRect(0, y, FIELD.width, 3)
    context.fillStyle = 'rgb(0 0 0 / 0.25)'
    for (const x of [0, FIELD.width - 34]) context.fillRect(x, y + 10, 34, gap - 20)
    context.fillStyle = 'rgb(143 240 255 / 0.35)'
    for (const x of [26, FIELD.width - 30]) context.fillRect(x, y + 30, 4, gap - 60)
  }
}

/** 5面: 赤く光る大きな星と、漂うもや */
function nebula(context: Context, scroll: number) {
  for (const { x, y, i } of flowing(4, scroll * 25, 190)) {
    const glow = context.createRadialGradient(x, y, 0, x, y, 190)
    glow.addColorStop(0, i % 2 ? 'rgb(255 150 90 / 0.2)' : 'rgb(226 90 160 / 0.2)')
    glow.addColorStop(1, 'rgb(255 120 90 / 0)')
    context.fillStyle = glow
    context.fillRect(x - 190, y - 190, 380, 380)
  }
  const sun = context.createLinearGradient(0, 20, 0, 260)
  sun.addColorStop(0, 'rgb(255 170 100 / 0.35)')
  sun.addColorStop(1, 'rgb(255 110 90 / 0.03)')
  context.fillStyle = sun
  context.beginPath()
  context.arc(345, 150, 105, 0, Math.PI * 2)
  context.fill()
}

const SCENES = [clouds, belt, plates, corridor, nebula]

function drawScene(context: Context, stage: number, scroll: number) {
  const sky = context.createLinearGradient(0, 0, 0, FIELD.height)
  sky.addColorStop(0, SKIES[stage][0])
  sky.addColorStop(1, SKIES[stage][1])
  context.fillStyle = sky
  context.fillRect(0, 0, FIELD.width, FIELD.height)
  SCENES[stage](context, scroll)
}

type Trip = {
  /** 次の面へどこまで来たか。0 から 1。 */
  travel: number
  /** 飛ぶ速さ。0 から 1。 */
  boost: number
  /** 動きを減らす設定か。 */
  still: boolean
}

/**
 * 背景を描く。次の面へ飛んでいる間は、次の面の景色が上から降りてきて、今の景色と入れ替わる。
 * 動きを減らす設定では、降りてくる代わりに、だんだん濃くする。
 */
export function drawScenery(context: Context, stage: number, scroll: number, { travel, boost, still }: Trip) {
  const { width, height } = FIELD
  drawScene(context, stage, scroll)
  if (travel > 0) {
    context.save()
    if (still) context.globalAlpha = travel
    else {
      context.beginPath()
      context.rect(0, 0, width, height * travel)
      context.clip()
    }
    drawScene(context, stage + 1, scroll)
    context.restore()
    if (!still && travel < 1) {
      // 景色の境目
      const edge = height * travel
      const light = context.createLinearGradient(0, edge - 70, 0, edge + 6)
      light.addColorStop(0, 'rgb(255 255 255 / 0)')
      light.addColorStop(0.92, 'rgb(200 232 255 / 0.55)')
      light.addColorStop(1, 'rgb(255 255 255 / 0)')
      context.fillStyle = light
      context.fillRect(0, edge - 70, width, 76)
    }
  }
  context.fillStyle = '#ffffff'
  for (const { x, y, depth } of STARS) {
    context.globalAlpha = 0.12 * depth + (still ? 0 : boost * 0.15)
    // 速く飛ぶほど、星が長い線になる
    const length = depth * 2 + (still ? 0 : boost * 70 * depth)
    context.fillRect(x, ((y + scroll * 35 * depth) % (height + length)) - length, depth, length)
  }
  context.globalAlpha = 1
}
