import { drawBadge, drawIcon } from '../../src/icons.ts'
import type { Icon } from '../../src/icons.ts'
import type { LifeBonus } from '../../src/lifeBonus.ts'
import { drawLifeBonus } from '../../src/lifeBonusView.ts'
import { BEAM_HALF_WIDTH, BEAM_LIT_SECONDS, BEAM_WARN_SECONDS, isLit } from './beam.ts'
import type { Beam } from './beam.ts'
import { BOMB_RADIUS, BOMB_SECONDS, MAX_BOMB_LEVEL } from './bomb.ts'
import { drawBoss } from './bossArt.ts'
import { ENEMIES } from './enemies.ts'
import type { Enemy, Kind } from './enemies.ts'
import type { Effects } from './effects.ts'
import { FIELD } from './field.ts'
import type { Point } from './field.ts'
import { bonusValues, sumOf } from './game.ts'
import type { Game, Item, ItemKind } from './game.ts'
import { BULLET_RADIUS } from './pattern.ts'
import { PLAYER } from './player.ts'
import { SKIES, drawScenery } from './scenery.ts'
import { STAGES } from './stages.ts'
import { boostOf, travelOf } from './travel.ts'

const FONT = "-apple-system, 'Hiragino Sans', 'Yu Gothic UI', 'Noto Sans JP', sans-serif"
const TEXT = '#f2f6ff'
const TEXT_MUTED = '#b3c1dc'
const GOLD = '#f2c14e'
const LINE = '#0d1630'

const COLORS: Record<Kind, string> = {
  scout: '#f0a35c',
  diver: '#f2766b',
  gunner: '#d991e8',
  spinner: '#f2cf5b',
  heavy: '#9fb0cf',
  rock: '#a98b72',
  pebble: '#a98b72',
  boss: '#e2738f',
}

/** 岩の形。角ごとに、中心からの距離を変える。 */
const stone = (reaches: readonly number[]) =>
  reaches.map((r, i) => {
    const angle = (i * Math.PI * 2) / reaches.length
    return [Math.cos(angle) * r, Math.sin(angle) * r] as const
  })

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
  rock: stone([1.1, 0.9, 1.08, 0.86, 1.1, 0.98, 0.84, 1.08, 0.92]),
  pebble: stone([1.15, 0.85, 1.1, 0.9, 1.15, 0.85]),
}

/** 画面の中央に出す知らせ。 */
export type Message = {
  sign: Icon
  /** 絵だけでは伝わらないときに添える、短い言葉。 */
  title?: string
}

export type View = {
  game: Game
  best: number
  /** 今のゲームを始めたときの最高得点。 */
  bestBefore: number
  effects: Effects
  /** 星が流れた秒数。 */
  sky: number
  /** 動きを減らす設定か。 */
  still: boolean
  message: Message | null
  /** 全面クリアのあと、残りを得点に変えているところ。 */
  bonus: LifeBonus | null
}

export function draw(context: CanvasRenderingContext2D, { game, best, bestBefore, effects, sky, still, message, bonus }: View) {
  const { width, height } = context.canvas
  context.setTransform(width / FIELD.width, 0, 0, height / FIELD.height, 0, 0)
  context.clearRect(0, 0, FIELD.width, FIELD.height)

  const travel = travelOf(game)
  const boost = boostOf(travel)
  drawScenery(context, game.stage, sky, { travel, boost, still })
  drawShots(context, game.shots)
  for (const item of game.items) drawItem(context, item)
  for (const { x, y, age } of game.bombs) drawBomb(context, x, y, age)
  for (const enemy of game.enemies) {
    if (enemy === game.boss) drawBoss(context, enemy, game.stage, game.player, shake(game, still))
    else drawEnemy(context, enemy)
  }
  /** 得点に変わるために飛び立った数。機体のあとに、子機が続く。 */
  const launched = bonus?.launched ?? 0
  const isCounting = bonus?.part === 'bonus' || bonus?.part === 'total'
  if (!isCounting) drawEffects(context, effects)
  for (const beam of game.beams) drawBeam(context, beam, still)
  if (game.phase !== 'over') drawPlayer(context, { ...game, helpers: game.helpers.slice(Math.max(launched - game.lives, 0)) }, boost)
  // よけるための物なので、ほかの何よりも手前に描く
  drawBullets(context, game.bullets)
  if (travel > 0) drawRoute(context, game.stage, travel, still)
  // 得点に変えた残りは、右上から減らし、得点に足していく
  const score = game.score - (bonus ? sumOf(bonusValues(game)) - bonus.counted : 0)
  const lives = Math.max(game.lives - launched, 0)
  drawStatus(context, { ...game, score, lives }, bonus ? Math.max(bestBefore, score) : best)
  if (bonus && isCounting) {
    drawBonus(context, game, bonus, score, still)
    drawEffects(context, effects)
  } else if (message && bonus?.part !== 'result') drawMessage(context, message)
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

/** 予告の間は細い線を出し、光る時刻に向けて幅を広げる。光ると、弾と同じ赤と白で塗る。 */
function drawBeam(context: CanvasRenderingContext2D, beam: Beam, still: boolean) {
  const strip = (half: number, color: string, alpha: number) => {
    context.globalAlpha = alpha
    context.fillStyle = color
    context.fillRect(beam.x - half, 0, half * 2, FIELD.height)
  }
  if (isLit(beam)) {
    // 消える前に細くなる
    const rest = Math.min((BEAM_WARN_SECONDS + BEAM_LIT_SECONDS - beam.age) / 0.15, 1)
    strip(BEAM_HALF_WIDTH * 1.5 * rest, '#ff4d6d', 0.35)
    strip(BEAM_HALF_WIDTH * rest, '#ff4d6d', 1)
    strip(BEAM_HALF_WIDTH * 0.55 * rest, '#ffffff', 1)
  } else {
    strip(BEAM_HALF_WIDTH * (beam.age / BEAM_WARN_SECONDS), '#ff4d6d', 0.28)
    strip(1.5, '#ff8fa3', still ? 0.9 : 0.6 + 0.4 * Math.sin(beam.age * 22))
  }
  context.globalAlpha = 1
}

/** 面の並びの地図。自機の絵が、終えた面から次の面へ進む。 */
function drawRoute(context: CanvasRenderingContext2D, stage: number, travel: number, still: boolean) {
  const [gap, y] = [78, 270]
  const xOf = (place: number) => FIELD.width / 2 + (place - (STAGES.length - 1) / 2) * gap
  const moved = still ? Math.round(travel) : Math.min(Math.max((travel - 0.2) / 0.5, 0), 1)
  const place = stage + moved ** 2 * (3 - 2 * moved)
  context.save()
  context.globalAlpha = Math.min(travel / 0.1, (1 - travel) / 0.1, 1)
  context.fillStyle = 'rgb(13 22 48 / 0.82)'
  context.beginPath()
  context.roundRect(20, y - 78, FIELD.width - 40, 124, 18)
  context.fill()
  context.lineCap = 'round'
  for (const [end, color] of [[STAGES.length - 1, '#4a5a80'], [place, '#8fd3ff']] as const) {
    context.strokeStyle = color
    context.lineWidth = 6
    context.beginPath()
    context.moveTo(xOf(0), y)
    context.lineTo(xOf(end), y)
    context.stroke()
  }
  STAGES.forEach((_, i) => {
    const x = xOf(i)
    const isReached = i <= place + 0.01
    const isNext = i === stage + 1
    const radius = isNext ? 20 + moved * 6 : 20
    context.beginPath()
    context.arc(x, y, radius, 0, Math.PI * 2)
    // その面の空の色で塗る
    context.fillStyle = SKIES[i][1]
    context.fill()
    context.strokeStyle = isReached ? '#8fd3ff' : '#4a5a80'
    context.lineWidth = 4
    context.stroke()
    drawText(context, String(i + 1), x, y + 8, '700 22px', isReached || isNext ? TEXT : TEXT_MUTED, 'center')
  })
  // 右を向いて進む
  context.translate(xOf(place), y - 48)
  context.rotate(Math.PI / 2)
  drawIcon(context, 'ship', 0, 0, TEXT, 1.5)
  context.restore()
}

function drawShots(context: CanvasRenderingContext2D, shots: readonly Point[]) {
  context.fillStyle = '#7cc8ff'
  context.globalAlpha = 0.75
  for (const { x, y } of shots) context.fillRect(x - 2, y - 9, 4, 18)
  context.globalAlpha = 1
}

function drawHelper(context: CanvasRenderingContext2D, { x, y }: Point) {
  context.beginPath()
  for (const [dx, dy] of [[0, -11], [8, 7], [0, 3], [-8, 7]]) context.lineTo(x + dx, y + dy)
  context.closePath()
  context.fillStyle = '#d9c8ff'
  context.fill()
  context.strokeStyle = '#7a4fc4'
  context.lineWidth = 2
  context.stroke()
}

function drawPlayer(context: CanvasRenderingContext2D, { player: { x, y }, safe, shield, helpers }: Game, boost: number) {
  if (boost > 0) {
    // 次の面へ飛ぶときの炎
    for (const [width, length, color] of [[9, 70, '#ff9d4d'], [5, 42, '#fff1c9']] as const) {
      context.fillStyle = color
      context.beginPath()
      context.moveTo(x - width, y + 12)
      context.lineTo(x, y + 12 + length * boost)
      context.lineTo(x + width, y + 12)
      context.fill()
    }
  }
  for (const helper of helpers) drawHelper(context, helper)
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
  if (shield) {
    // バリア。当たらない間の輪と見分けられるように、中も塗る
    context.fillStyle = 'rgb(127 233 242 / 0.2)'
    context.strokeStyle = '#7fe9f2'
    context.lineWidth = 3
    context.beginPath()
    context.arc(x, y, 25, 0, Math.PI * 2)
    context.fill()
    context.stroke()
  }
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
  const isStone = kind === 'rock' || kind === 'pebble'
  const angle = kind === 'spinner' || isStone ? age * 1.5 : 0
  const [cos, sin] = [Math.cos(angle) * radius, Math.sin(angle) * radius]
  context.beginPath()
  for (const [dx, dy] of SHAPES[kind]) context.lineTo(x + dx * cos - dy * sin, y + dx * sin + dy * cos)
  context.closePath()
  context.fillStyle = flash > 0 ? '#ffe9d6' : COLORS[kind]
  context.fill()
  context.strokeStyle = LINE
  context.lineWidth = 2
  context.stroke()
  if (!isStone) return fillCircles(context, [{ x, y }], radius * 0.28, LINE)
  // くぼみ
  for (const [dx, dy, size] of [[-0.35, -0.25, 0.24], [0.35, 0.1, 0.17], [-0.1, 0.45, 0.13]]) {
    const at = { x: x + dx * cos - dy * sin, y: y + dx * sin + dy * cos }
    fillCircles(context, [at], radius * size, '#7d6350')
  }
}

/** 倒されたボスの震え。だんだん激しくなる。 */
function shake({ phase, time }: Game, still: boolean): Point {
  if (phase !== 'dying' || still) return { x: 0, y: 0 }
  return { x: Math.sin(time * 47) * (1 + time * 1.5), y: Math.cos(time * 39) * (1 + time) }
}

const ITEM_COLORS: Record<ItemKind, string> = { power: '#17804f', bomb: '#2f6fc4', shield: '#0e7f8c', helper: '#7a4fc4', life: '#c2501f' }

/** 飛んでいるボム。自機の弾と同じ青で、敵の弾と見まちがえないようにする。 */
function drawBomb(context: CanvasRenderingContext2D, x: number, y: number, age: number) {
  fillCircles(context, [{ x, y }], BOMB_RADIUS + 5 + Math.sin(age * 30) * 2, 'rgb(143 211 255 / 0.35)')
  fillCircles(context, [{ x, y }], BOMB_RADIUS, '#2f6fc4')
  context.strokeStyle = '#ffffff'
  context.lineWidth = 2
  context.stroke()
  drawIcon(context, 'bomb', x, y, '#ffffff', 0.65)
}

function drawItem(context: CanvasRenderingContext2D, { kind, x, y }: Item) {
  fillCircles(context, [{ x, y }], 15, '#ffffff')
  fillCircles(context, [{ x, y }], 13, ITEM_COLORS[kind])
  if (kind !== 'power') return drawIcon(context, kind === 'life' ? 'ship' : kind, x, y, '#ffffff', 0.8)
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

/** ブロック崩しの全面クリアと同じ見せ方。後ろの星と重なっても読めるように、板を敷く。 */
function drawBonus(context: CanvasRenderingContext2D, { lives, helpers }: Game, bonus: LifeBonus, score: number, still: boolean) {
  context.fillStyle = 'rgb(13 22 48 / 0.82)'
  context.beginPath()
  context.roundRect(40, 140, FIELD.width - 80, 374, 18)
  context.fill()
  drawText(context, '全面クリア！', FIELD.width / 2, 210, '800 46px', GOLD, 'center')
  drawLifeBonus(context, bonus, score, {
    font: FONT,
    text: TEXT,
    muted: TEXT_MUTED,
    accent: '#ffb06b',
    label: helpers.length > 0 ? '残りの機体と子機' : '残りの機体',
    drawLife: (x, y, index) => (index < lives ? drawIcon(context, 'ship', x, y, TEXT, 1.3) : drawHelper(context, { x, y })),
    // 子機は、画面の中のその場所から飛んでくる
    startOf: (index) => helpers[index - lives],
    still,
  })
}

function drawEffects(context: CanvasRenderingContext2D, { sparks, waves, blasts, gains }: Effects) {
  // 敵の弾が見えるように、中は薄く塗り、縁をはっきりさせる
  for (const { x, y, life, reach } of blasts) {
    const radius = reach * (1 - life ** 3 * 0.7)
    context.globalAlpha = life * 0.4
    fillCircles(context, [{ x, y }], radius, '#8fd3ff')
    context.globalAlpha = life
    context.strokeStyle = '#e4f5ff'
    context.lineWidth = 2 + life * 6
    context.beginPath()
    context.arc(x, y, radius, 0, Math.PI * 2)
    context.stroke()
  }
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
  for (const { x, y, life } of gains) {
    context.globalAlpha = Math.min(life * 2.4, 1)
    // 画面の左右からはみ出さないようにする
    const at = { x: Math.min(Math.max(x, 34), FIELD.width - 34), y: y - (1 - life) * 28 }
    fillCircles(context, [at], 27, '#ffffff')
    fillCircles(context, [at], 24, ITEM_COLORS.life)
    drawIcon(context, 'ship', at.x, at.y, '#ffffff', 1.45)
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

function drawStatus(context: CanvasRenderingContext2D, { score, stage, lives, bombLevel, fuse, boss }: Game, best: number) {
  drawIcon(context, 'star', 26, 25, GOLD, 0.85)
  drawText(context, String(score), 42, 32, '600 20px', TEXT, 'left')
  drawIcon(context, 'crown', 26, 49, TEXT_MUTED, 0.65)
  drawText(context, String(best), 42, 54, '15px', TEXT_MUTED, 'left')
  drawStages(context, stage)
  drawCount(context, 'ship', lives, 25, TEXT)
  drawCharge(context, bombLevel, 1 - fuse / BOMB_SECONDS)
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

/** 次のボムまでを輪で、ボムの強さを点の数で見せる。 */
function drawCharge(context: CanvasRenderingContext2D, level: number, charge: number) {
  const [x, y] = [FIELD.width - 27, 51]
  context.lineWidth = 3
  for (const [part, color] of [[1, '#3d4f7c'], [charge, '#8fd3ff']] as const) {
    context.strokeStyle = color
    context.beginPath()
    context.arc(x, y, 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * part)
    context.stroke()
  }
  drawIcon(context, 'bomb', x, y, '#8fc0ff', 0.6)
  for (let i = 0; i < MAX_BOMB_LEVEL; i++) {
    fillCircles(context, [{ x: x - 52 + i * 10, y }], 3, i < level ? '#8fd3ff' : '#3d4f7c')
  }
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

const SIGN_COLORS: Partial<Record<Icon, string>> = { ship: '#2f6fc4', trophy: '#c98a06', dizzy: '#b8323f' }

function drawMessage(context: CanvasRenderingContext2D, { sign, title }: Message) {
  const x = FIELD.width / 2
  const y = 270
  // 後ろの敵や弾と重なっても読めるように、板を敷く
  context.fillStyle = 'rgb(13 22 48 / 0.82)'
  context.beginPath()
  const width = title ? 300 : 128
  context.roundRect(x - width / 2, y - 64, width, title ? 176 : 128, 16)
  context.fill()
  if (sign === 'dizzy') drawIcon(context, sign, x, y, SIGN_COLORS.dizzy!, 3.8)
  else drawBadge(context, sign, x, y, SIGN_COLORS[sign] ?? '#5b6b86', 42)
  if (title) drawText(context, title, x, y + 86, '700 32px', TEXT, 'center')
}
