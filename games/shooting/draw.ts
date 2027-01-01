import { drawBadge, drawIcon } from '../../src/icons.ts'
import type { Icon } from '../../src/icons.ts'
import { drawBoss } from './bossArt.ts'
import { ENEMIES } from './enemies.ts'
import type { Enemy, Kind } from './enemies.ts'
import type { Effects } from './effects.ts'
import { FIELD } from './field.ts'
import type { Point } from './field.ts'
import type { Game, Item } from './game.ts'
import { BULLET_RADIUS } from './pattern.ts'
import { PLAYER } from './player.ts'
import { STAGES } from './stages.ts'

const FONT = "-apple-system, 'Hiragino Sans', 'Yu Gothic UI', 'Noto Sans JP', sans-serif"
const TEXT = '#f2f6ff'
const TEXT_MUTED = '#b3c1dc'
const GOOD = '#a8f0c0'
const GOLD = '#f2c14e'
const LINE = '#0d1630'

/** 面ごとの、空の上と下の色。 */
const SKIES = [
  ['#16244a', '#2a4478'],
  ['#2a1b4a', '#523a78'],
  ['#10303c', '#245a62'],
]

const COLORS: Record<Kind, string> = {
  scout: '#f0a35c',
  diver: '#f2766b',
  gunner: '#d991e8',
  spinner: '#f2cf5b',
  heavy: '#9fb0cf',
  boss: '#e2738f',
}

/** 機体の形。半径を 1 としたときの頂点で、下が前。 */
const SHAPES: Record<Exclude<Kind, 'boss'>, readonly (readonly [number, number])[]> = {
  scout: [[0, 1], [0.95, -0.7], [0, -0.3], [-0.95, -0.7]],
  diver: [[0, 1.15], [0.55, -0.2], [0.85, -0.9], [0, -0.55], [-0.85, -0.9], [-0.55, -0.2]],
  gunner: [[0.35, 1], [0.4, 0.2], [1, 0.35], [0.7, -0.75], [-0.7, -0.75], [-1, 0.35], [-0.4, 0.2], [-0.35, 1]],
  spinner: Array.from({ length: 16 }, (_, i) => {
    const [angle, r] = [(i * Math.PI) / 8, i % 2 ? 0.72 : 1.05]
    return [Math.cos(angle) * r, Math.sin(angle) * r] as const
  }),
  heavy: [[0.45, 1], [1, 0.45], [1, -0.55], [0.55, -1], [-0.55, -1], [-1, -0.55], [-1, 0.45], [-0.45, 1]],
}

/** 流れる星。位置は決まった計算で散らす。 */
const STARS = Array.from({ length: 50 }, (_, i) => ({
  x: (i * 197.3) % FIELD.width,
  y: (i * 311.7) % FIELD.height,
  depth: 1 + (i % 3),
}))

/** 画面の中央に出す知らせ。 */
export type Message = {
  sign: Icon
  /** 何が起きたかを伝える短い言葉。 */
  title: string
  /** title を補う、小さな文。 */
  note?: string
  score?: number
  /** 全面クリアのときの、残りの数で入った得点。 */
  bonus?: { lives: number; points: number }
  /** 更新した最高得点。 */
  newBest?: number
  /** 次にする操作。 */
  prompt?: string
}

export type View = {
  game: Game
  best: number
  effects: Effects
  /** 星が流れた秒数。 */
  sky: number
  /** 動きを減らす設定か。 */
  still: boolean
  message: Message | null
}

export function draw(context: CanvasRenderingContext2D, { game, best, effects, sky, still, message }: View) {
  const { width, height } = context.canvas
  context.setTransform(width / FIELD.width, 0, 0, height / FIELD.height, 0, 0)
  context.clearRect(0, 0, FIELD.width, FIELD.height)

  drawSky(context, game.stage, sky)
  drawShots(context, game.shots)
  for (const item of game.items) drawItem(context, item)
  for (const enemy of game.enemies) {
    if (enemy === game.boss) drawBoss(context, enemy, game.stage, game.player, shake(game, still))
    else drawEnemy(context, enemy)
  }
  drawEffects(context, effects)
  if (game.phase !== 'over') drawPlayer(context, game)
  // よけるための物なので、ほかの何よりも手前に描く
  drawBullets(context, game.bullets)
  drawStatus(context, game, best)
  if (message) drawMessage(context, message)
}

function drawSky(context: CanvasRenderingContext2D, stage: number, seconds: number) {
  const sky = context.createLinearGradient(0, 0, 0, FIELD.height)
  sky.addColorStop(0, SKIES[stage][0])
  sky.addColorStop(1, SKIES[stage][1])
  context.fillStyle = sky
  context.fillRect(0, 0, FIELD.width, FIELD.height)
  context.fillStyle = '#ffffff'
  for (const { x, y, depth } of STARS) {
    context.globalAlpha = 0.12 * depth
    context.fillRect(x, (y + seconds * 35 * depth) % FIELD.height, depth, depth * 2)
  }
  context.globalAlpha = 1
}

/** 同じ色の丸は、まとめて1回で塗る。弾が増えても重くならない。 */
function fillCircles(context: CanvasRenderingContext2D, points: readonly Point[], radius: number, color: string) {
  context.fillStyle = color
  context.beginPath()
  for (const { x, y } of points) {
    context.moveTo(x + radius, y)
    context.arc(x, y, radius, 0, Math.PI * 2)
  }
  context.fill()
}

function drawBullets(context: CanvasRenderingContext2D, bullets: readonly Point[]) {
  fillCircles(context, bullets, BULLET_RADIUS + 2, '#ff4d6d')
  fillCircles(context, bullets, BULLET_RADIUS - 1.5, '#ffffff')
}

function drawShots(context: CanvasRenderingContext2D, shots: readonly Point[]) {
  context.fillStyle = '#7cc8ff'
  context.globalAlpha = 0.75
  for (const { x, y } of shots) context.fillRect(x - 2, y - 9, 4, 18)
  context.globalAlpha = 1
}

function drawPlayer(context: CanvasRenderingContext2D, { player: { x, y }, safe }: Game) {
  const shape = [[0, -20], [5, -6], [17, 9], [17, 14], [5, 11], [0, 16], [-5, 11], [-17, 14], [-17, 9], [-5, -6]]
  context.beginPath()
  for (const [dx, dy] of shape) context.lineTo(x + dx, y + dy)
  context.closePath()
  context.fillStyle = '#dcebff'
  context.fill()
  context.strokeStyle = '#4d8fe0'
  context.lineWidth = 2
  context.stroke()
  // 当たり判定の場所
  fillCircles(context, [{ x, y }], PLAYER.radius + 2, '#1c3a70')
  fillCircles(context, [{ x, y }], PLAYER.radius, '#5cffb0')
  if (safe === 0) return
  // 当たらない間は、輪で囲む。終わりが近づくと薄くなる
  context.globalAlpha = Math.min(safe, 1)
  context.strokeStyle = '#8fd3ff'
  context.lineWidth = 3
  context.beginPath()
  context.arc(x, y, 30, 0, Math.PI * 2)
  context.stroke()
  context.globalAlpha = 1
}

function drawEnemy(context: CanvasRenderingContext2D, { kind, x, y, age, flash }: Enemy) {
  if (kind === 'boss') return
  const { radius } = ENEMIES[kind]
  const angle = kind === 'spinner' ? age * 1.5 : 0
  const [cos, sin] = [Math.cos(angle) * radius, Math.sin(angle) * radius]
  context.beginPath()
  for (const [dx, dy] of SHAPES[kind]) context.lineTo(x + dx * cos - dy * sin, y + dx * sin + dy * cos)
  context.closePath()
  context.fillStyle = flash > 0 ? '#ffe9d6' : COLORS[kind]
  context.fill()
  context.strokeStyle = LINE
  context.lineWidth = 2
  context.stroke()
  fillCircles(context, [{ x, y }], radius * 0.28, LINE)
}

/** 倒されたボスの震え。だんだん激しくなる。 */
function shake({ phase, time }: Game, still: boolean): Point {
  if (phase !== 'dying' || still) return { x: 0, y: 0 }
  return { x: Math.sin(time * 47) * (1 + time * 1.5), y: Math.cos(time * 39) * (1 + time) }
}

function drawItem(context: CanvasRenderingContext2D, { kind, x, y }: Item) {
  fillCircles(context, [{ x, y }], 15, '#ffffff')
  fillCircles(context, [{ x, y }], 13, kind === 'power' ? '#17804f' : '#2f6fc4')
  if (kind === 'bomb') return drawIcon(context, 'bomb', x, y, '#ffffff', 0.8)
  context.strokeStyle = '#ffffff'
  context.lineWidth = 3
  context.beginPath()
  for (const dy of [-5, 1]) {
    context.moveTo(x - 6, y + dy + 5)
    context.lineTo(x, y + dy)
    context.lineTo(x + 6, y + dy + 5)
  }
  context.stroke()
}

function drawEffects(context: CanvasRenderingContext2D, { sparks, waves }: Effects) {
  for (const { x, y, size, life, color } of sparks) {
    context.globalAlpha = life
    context.fillStyle = color
    context.fillRect(x - size / 2, y - size / 2, size, size)
  }
  for (const { x, y, reach, life, color } of waves) {
    context.globalAlpha = life * 0.7
    context.strokeStyle = color
    context.lineWidth = 4
    context.beginPath()
    context.arc(x, y, reach * (1 - life ** 2), 0, Math.PI * 2)
    context.stroke()
  }
  context.globalAlpha = 1
}

function drawText(
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  font: string,
  color: string,
  align: CanvasTextAlign,
) {
  context.font = `${font} ${FONT}`
  context.fillStyle = color
  context.textAlign = align
  context.fillText(text, x, y)
}

function drawStatus(context: CanvasRenderingContext2D, { score, stage, lives, bombs, boss }: Game, best: number) {
  drawIcon(context, 'star', 26, 25, GOLD, 0.85)
  drawText(context, String(score), 42, 32, '600 20px', TEXT, 'left')
  drawIcon(context, 'crown', 26, 49, TEXT_MUTED, 0.65)
  drawText(context, String(best), 42, 54, '15px', TEXT_MUTED, 'left')
  drawStages(context, stage)
  drawCount(context, 'ship', lives, 25, TEXT)
  drawCount(context, 'bomb', bombs, 49, '#8fc0ff')
  if (boss) drawBossHealth(context, stage, boss.hp / boss.maxHp)
}

/**
 * ボスの残りの体力。上の横棒のほかに、左右の端にも縦棒を出し、下で弾をよけながらでも目に入るようにする。
 * 切れ目は、撃ち方が変わるところ。
 */
function drawBossHealth(context: CanvasRenderingContext2D, stage: number, health: number) {
  const phases = STAGES[stage].boss.phases.length
  const color = health > 0.5 ? '#6fe0a0' : health > 0.25 ? '#ffc94d' : '#ff6b5e'
  const [top, bottom, thick] = [84, FIELD.height - 12, 8]
  const bar = (x: number, y: number, width: number, height: number, fill: string) => {
    context.fillStyle = fill
    context.beginPath()
    context.roundRect(x, y, width, height, Math.min(width, height) / 2)
    context.fill()
  }
  bar(16, 66, FIELD.width - 32, thick, LINE)
  if (health > 0) bar(16, 66, (FIELD.width - 32) * health, thick, color)
  for (const x of [3, FIELD.width - 3 - thick]) {
    bar(x, top, thick, bottom - top, LINE)
    if (health > 0) bar(x, bottom - (bottom - top) * health, thick, (bottom - top) * health, color)
    context.fillStyle = '#ffffff'
    for (let i = 1; i < phases; i++) context.fillRect(x, bottom - ((bottom - top) * i) / phases - 1, thick, 3)
  }
}

/** 面の数だけ点を並べ、終えた面は塗り、今の面は大きくする。 */
function drawStages(context: CanvasRenderingContext2D, stage: number) {
  STAGES.forEach((_, i) => {
    const x = FIELD.width / 2 + (i - (STAGES.length - 1) / 2) * 20
    fillCircles(context, [{ x, y: 25 }], i === stage ? 7 : 4, i <= stage ? '#8fd3ff' : '#6b7fa8')
  })
}

/** 右上に、数だけ絵を並べる。多いときと 0 のときは、絵1つと数字にする。 */
function drawCount(context: CanvasRenderingContext2D, icon: Icon, count: number, y: number, color: string) {
  const right = FIELD.width - 16
  const many = count > 4
  if (many) drawText(context, `×${count}`, right, y + 6, '600 17px', color, 'right')
  const left = many ? right - context.measureText(`×${count}`).width - 14 : right - 10
  context.globalAlpha = count === 0 ? 0.3 : 1
  for (let i = 0; i < (many ? 1 : Math.max(count, 1)); i++) drawIcon(context, icon, left - i * 23, y, color, 0.8)
  context.globalAlpha = 1
}

const SIGN_COLORS: Partial<Record<Icon, string>> = { ship: '#2f6fc4', check: '#17804f', trophy: '#c98a06', skull: '#b8323f', dizzy: '#b8323f' }

function drawMessage(context: CanvasRenderingContext2D, { sign, title, note, score, bonus, newBest, prompt }: Message) {
  const x = FIELD.width / 2
  const rows = Number(score !== undefined) + Number(bonus !== undefined) + Number(newBest !== undefined)
  let y = 270
  // 後ろの敵や弾と重なっても読めるように、板を敷く
  context.fillStyle = 'rgb(13 22 48 / 0.82)'
  context.beginPath()
  context.roundRect(x - 150, y - 64, 300, 176 + (note ? 34 : 0) + rows * 38 + (prompt ? 48 : 0), 16)
  context.fill()
  if (sign === 'dizzy') drawIcon(context, sign, x, y, SIGN_COLORS.dizzy!, 3.8)
  else drawBadge(context, sign, x, y, SIGN_COLORS[sign] ?? '#5b6b86', 42)
  y += 86
  drawText(context, title, x, y, '700 32px', TEXT, 'center')
  if (note) drawText(context, note, x, (y += 34), '600 20px', TEXT_MUTED, 'center')
  y += 34
  const row = (icon: Icon, text: string, color: string) => {
    context.font = `700 24px ${FONT}`
    const width = context.measureText(text).width + 34
    drawIcon(context, icon, x - width / 2 + 12, y, color, 1.1)
    drawText(context, text, x - width / 2 + 34, y + 8, '700 24px', color, 'left')
    y += 38
  }
  if (score !== undefined) row('star', String(score), TEXT)
  if (bonus) row('ship', `×${bonus.lives}  +${bonus.points}`, TEXT_MUTED)
  if (newBest !== undefined) row('crown', String(newBest), GOLD)
  if (prompt) drawText(context, prompt, x, y + 16, '700 24px', GOOD, 'center')
}
