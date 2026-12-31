import { BALL } from './ball.ts'
import { createBest, isNewBest, updateBest } from './best.ts'
import { BLOCK } from './blocks.ts'
import { comboBonus } from './combo.ts'
import { createComboView } from './comboView.ts'
import { ENEMY, SHOT } from './enemy.ts'
import type { Enemy } from './enemy.ts'
import type { GameEvent } from './events.ts'
import { BONUS_PER_LIFE, advance, createGame, placePaddle, press } from './game.ts'
import type { Game, Phase } from './game.ts'
import type { ItemKind } from './item.ts'
import { ITEM_LOOKS, drawBlockMark, drawCapsule, drawItem } from './itemView.ts'
import { FIELD, PADDLE, centerPaddle, directionFromKeys, dragPaddle } from './paddle.ts'
import { PIECE, breakBlock, movePieces } from './pieces.ts'
import type { Piece } from './pieces.ts'
import { playSound } from './sound.ts'
import { STAGES } from './stages.ts'
import { WALL } from './wall.ts'
import type { Wall } from './wall.ts'
import { load, save } from '../../src/storage.ts'
import { unlockSound } from '../../src/sound.ts'
import { setUpHelp } from '../../src/help.ts'

const main = document.querySelector('main')!
const canvas = document.querySelector<HTMLCanvasElement>('#game')!
const soundButton = document.querySelector<HTMLButtonElement>('#sound')!
const context = canvas.getContext('2d')!

/** 上の段から順に使う色。 */
const ROW_COLORS = ['#6a5acd', '#3d8fd6', '#1f9e96', '#6fa83a', '#d9a21b', '#c9557f']
const PADDLE_COLOR = '#2f6fc4'
const BALL_COLOR = '#e8743b'
/** 伸びている間のバーの色。 */
const WIDE = ITEM_LOOKS.wide.color
/** 敵の弾と、縮んでいる間のバーの色。 */
const NARROW = '#c0392b'
const TEXT = '#22304a'
const TEXT_MUTED = '#5b6b86'
const FONT = "-apple-system, 'Hiragino Sans', 'Yu Gothic UI', 'Noto Sans JP', sans-serif"

type Popup = { text: string; x: number; y: number; life: number; color?: string }

const keys = { left: false, right: false }
let game = createGame()
/** 飛び散っている途中のかけら。 */
let pieces: Piece[] = []
/** 壊した場所に浮かべる、ボーナスなどの文。life は 1 から始まり、0 になると消える。 */
let popup: Popup | null = null
/** 取ったアイテムの効き目を、バーの上に知らせる文。 */
let notice: Popup | null = null
/** 別のタブやアプリへ移って、止めているところ。 */
let paused = false
/** 画面の説明を、指とマウスのどちら向けにするか。最後に使ったほうに合わせる。 */
let usesTouch = window.matchMedia('(pointer: coarse)').matches

const SOUND_KEY = 'breakout-sound'
const BEST_KEY = 'breakout-best'

let soundOn = load(SOUND_KEY) !== 'off'
let best = createBest(load(BEST_KEY))

function showSound() {
  soundButton.textContent = soundOn ? '音 オン' : '音 オフ'
  soundButton.setAttribute('aria-pressed', String(soundOn))
}
showSound()

soundButton.addEventListener('click', (event) => {
  soundOn = !soundOn
  showSound()
  if (soundOn) unlockSound()
  // マウスや指で押したあとは選択を外し、スペースキーをゲームの操作に戻す。キーで押したときは detail が 0 になる
  if (event.detail > 0) soundButton.blur()
  save(SOUND_KEY, soundOn ? 'on' : 'off')
})

// 指では、触れたときではなく離したときに、音を鳴らしてよい操作とみなされる
for (const type of ['keydown', 'pointerdown', 'pointerup']) {
  // 音がオフの間は、スマホで流している音楽などを止めないように、何もしない
  window.addEventListener(type, () => soundOn && unlockSound(), true)
}

/** 動きを減らす設定の人には、かけらを飛ばさない。 */
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

const comboView = createComboView(FONT, () => reducedMotion.matches)

function popupFor(event: GameEvent): Popup | null {
  if (event.type === 'defeat') {
    const bonus = comboBonus(event.combo)
    const { x, y } = event.enemy
    return { text: `撃破 +${ENEMY.score + bonus}`, x: x + ENEMY.width / 2, y, life: 1 }
  }
  if (event.type !== 'break' || event.combo < 2) return null
  const { x, y } = event.block
  return { text: `+${comboBonus(event.combo)}`, x: x + BLOCK.width / 2, y, life: 1 }
}

function noticeFor(kind: ItemKind, { paddle }: Game): Popup {
  const { text, color } = ITEM_LOOKS[kind]
  return { text, color, x: paddle.x + paddle.width / 2, y: PADDLE.y - 24, life: 1.4 }
}

/** 次の状態に変え、その間に起きたことに音と演出を付ける。 */
function update(next: Game) {
  for (const event of next.events) {
    if (soundOn) playSound(event)
    popup = popupFor(event) ?? popup
    if (event.type === 'catch') notice = noticeFor(event.kind, next)
    if (event.type === 'break') {
      comboView.hit(event.combo, event.block.x + BLOCK.width / 2, event.block.y + BLOCK.height / 2)
    } else if (event.type === 'defeat') {
      comboView.hit(event.combo, event.enemy.x + ENEMY.width / 2, event.enemy.y + ENEMY.height / 2)
    }
    if (reducedMotion.matches) continue
    if (event.type === 'break') pieces.push(...breakBlock(event.block, Math.random))
    if (event.type === 'defeat') pieces.push(...breakBlock({ ...event.enemy, row: 0, score: 0, item: null }, Math.random))
  }
  if (next.phase !== 'playing') comboView.clear()
  if (next.score !== game.score) {
    const previousBest = best.best
    best = updateBest(best, game.score, next.score)
    // 途中で閉じても残るように、終わるのを待たずに保存する
    if (best.best > previousBest) save(BEST_KEY, String(best.best))
  }
  game = next
}

function pauseIfPlaying() {
  if (game.phase === 'playing') paused = true
}

// 戻ってきたときに、いきなりボールが動き出さないようにする
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseIfPlaying()
})
setUpHelp({ onOpen: pauseIfPlaying })

function pressButton() {
  if (paused) {
    paused = false
    return
  }
  // 毎回同じ飛び方にならないように、左右どちらかへ 15〜35 度傾ける
  const degrees = (15 + Math.random() * 20) * (Math.random() < 0.5 ? -1 : 1)
  update(press(game, (degrees * Math.PI) / 180))
}

function setKey(event: KeyboardEvent, pressed: boolean) {
  if (event.key === 'ArrowLeft') keys.left = pressed
  else if (event.key === 'ArrowRight') keys.right = pressed
  else return
  event.preventDefault()
}

window.addEventListener('keydown', (event) => {
  // Alt+← の「戻る」など、ブラウザの操作は妨げない
  if (event.altKey || event.ctrlKey || event.metaKey) return
  if (event.key === ' ') {
    // ボタンをキーで選んでいるときは、ボタンの操作にする
    if (event.target instanceof HTMLButtonElement) return
    // ページが下へ動かないようにする
    event.preventDefault()
    // 押しっぱなしで、終わった画面をすぐ飛ばさないようにする
    if (!event.repeat) pressButton()
    return
  }
  setKey(event, true)
})
window.addEventListener('keyup', (event) => setKey(event, false))
// キーを押したまま別の画面へ移ると keyup が届かないので、離したことにする
window.addEventListener('blur', () => {
  keys.left = false
  keys.right = false
})

// 画面の外へ少しはみ出しても操作が続くように、window で受け取る
window.addEventListener('pointermove', (event) => {
  // マウスを動かしていなくても、ページを開いた直後などに届くことがある
  if (event.pointerType === 'touch') return
  if (event.pointerType === 'mouse' && event.movementX === 0 && event.movementY === 0) return
  const rect = canvas.getBoundingClientRect()
  game = placePaddle(game, centerPaddle(game.paddle, ((event.clientX - rect.left) / rect.width) * FIELD.width))
})

canvas.addEventListener('pointerdown', (event) => {
  if (event.pointerType === 'touch') return
  usesTouch = false
  pressButton()
})

/** 指がこの距離（画面の px）より動いたら、タップではなくバーの操作とみなす。 */
const TAP_DISTANCE = 10

/** 操作に使っている指。2本目以降の指は無視する。 */
let finger: { id: number; startX: number; startY: number; x: number; tap: boolean; phase: Phase } | null = null

// ゲーム画面の下の余白でも操作できるように、main で受け取る
main.addEventListener('pointerdown', (event) => {
  if (event.pointerType !== 'touch' || finger || (event.target as Element).closest('a, button')) return
  usesTouch = true
  const { pointerId: id, clientX: x, clientY: y } = event
  finger = { id, startX: x, startY: y, x, tap: true, phase: game.phase }
})
main.addEventListener('pointermove', (event) => {
  if (finger?.id !== event.pointerId) return
  const { clientX: x, clientY: y } = event
  if (Math.hypot(x - finger.startX, y - finger.startY) > TAP_DISTANCE) finger.tap = false
  game = placePaddle(game, dragPaddle(game.paddle, ((x - finger.x) / canvas.clientWidth) * FIELD.width))
  finger.x = x
})
main.addEventListener('pointerup', (event) => {
  if (finger?.id !== event.pointerId) return
  // 指を置いている間にゲームが終わったときは、離しただけでやり直しにしない
  if (finger.tap && finger.phase === game.phase) pressButton()
  finger = null
})
main.addEventListener('pointercancel', (event) => {
  if (finger?.id === event.pointerId) finger = null
})

/** 高解像度の画面でもぼやけないように、表示の大きさに合わせて描く。 */
function resize() {
  const scale = window.devicePixelRatio || 1
  canvas.width = Math.round(canvas.clientWidth * scale)
  canvas.height = Math.round(canvas.clientHeight * scale)
}

function drawText(text: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign) {
  context.font = `${font} ${FONT}`
  context.fillStyle = color
  context.textAlign = align
  context.fillText(text, x, y)
}

function rowColor(row: number): string {
  return ROW_COLORS[row % ROW_COLORS.length]
}

function drawMessage(title: string | null, detail: string) {
  const x = FIELD.width / 2
  if (title) drawText(title, x, 350, '700 36px', TEXT, 'center')
  drawText(detail, x, 390, '18px', TEXT_MUTED, 'center')
}

/** 伸びている間は色を変え、元に戻る前の3秒は、ゆっくり点滅して知らせる。 */
function paddleColor({ wideSeconds, narrowSeconds }: Game): string {
  if (!isLit(Math.max(wideSeconds, narrowSeconds))) return PADDLE_COLOR
  return wideSeconds > 0 ? WIDE : NARROW
}

/** 効き目の残り seconds 秒のとき、色を付けるか。終わる前の3秒は点滅する。 */
function isLit(seconds: number): boolean {
  return seconds > 0 && (seconds >= 3 || seconds % 0.6 >= 0.3)
}

function ballColor({ pierceSeconds, slowSeconds }: Game): string {
  if (isLit(pierceSeconds)) return ITEM_LOOKS.pierce.color
  return isLit(slowSeconds) ? ITEM_LOOKS.slow.color : BALL_COLOR
}

/** ブロックと違って壊れないことが分かるように、びょうを付けた金属の板にする。 */
function drawWall({ x, y }: Wall) {
  context.fillStyle = '#6b7890'
  context.beginPath()
  context.roundRect(x, y, WALL.width, WALL.height, 3)
  context.fill()
  context.fillStyle = '#d5dce8'
  for (const rivet of [10, WALL.width / 2, WALL.width - 10]) {
    context.beginPath()
    context.arc(x + rivet, y + WALL.height / 2, 2.5, 0, Math.PI * 2)
    context.fill()
  }
}

function drawEnemy({ x, y, vx }: Enemy) {
  const { width, height } = ENEMY
  context.fillStyle = rowColor(0)
  // 丸い頭と、ぎざぎざのすそ
  context.beginPath()
  context.moveTo(x, y + height)
  context.lineTo(x, y + 16)
  context.quadraticCurveTo(x, y, x + width / 2, y)
  context.quadraticCurveTo(x + width, y, x + width, y + 16)
  context.lineTo(x + width, y + height)
  for (let i = 5; i > 0; i--) context.lineTo(x + (width * i) / 6, y + height - (i % 2 === 1 ? 7 : 0))
  context.closePath()
  context.fill()
  // 目は進む向きを見る
  for (const eye of [16, 32]) {
    context.fillStyle = '#fff'
    context.beginPath()
    context.arc(x + eye, y + 14, 5.5, 0, Math.PI * 2)
    context.fill()
    context.fillStyle = TEXT
    context.beginPath()
    context.arc(x + eye + Math.sign(vx) * 2, y + 14, 2.5, 0, Math.PI * 2)
    context.fill()
  }
}

/** ブロックに重なっても読めるように、白くふちどる。 */
function drawPopup({ text, x, y, life, color = TEXT }: Popup) {
  const top = y - (reducedMotion.matches ? 0 : (1 - life) * 24)
  context.globalAlpha = Math.min(life * 2, 1)
  context.lineWidth = 5
  context.lineJoin = 'round'
  context.strokeStyle = '#fff'
  context.font = `700 18px ${FONT}`
  context.textAlign = 'center'
  // 画面の左右からはみ出さないようにする
  const half = context.measureText(text).width / 2 + 8
  const left = Math.min(Math.max(x, half), FIELD.width - half)
  context.strokeText(text, left, top)
  drawText(text, left, top, '700 18px', color, 'center')
  context.globalAlpha = 1
}

function draw() {
  context.setTransform(canvas.width / FIELD.width, 0, 0, canvas.height / FIELD.height, 0, 0)
  context.clearRect(0, 0, FIELD.width, FIELD.height)
  const { x: shakeX, y: shakeY } = comboView.offset()
  context.translate(shakeX, shakeY)
  comboView.drawBack(context)

  drawText(`得点 ${game.score}`, 16, 34, '600 20px', TEXT, 'left')
  drawText(`最高 ${best.best}`, 16, 56, '14px', TEXT_MUTED, 'left')
  drawText(`${game.stage + 1} / ${STAGES.length} 面`, FIELD.width / 2, 34, '600 20px', TEXT, 'center')
  drawText(`残り ${game.lives}`, FIELD.width - 16, 34, '600 20px', TEXT, 'right')

  for (const block of game.blocks) {
    context.fillStyle = rowColor(block.row)
    context.beginPath()
    context.roundRect(block.x, block.y, BLOCK.width, BLOCK.height, 4)
    context.fill()
    if (block.item) drawBlockMark(context, block, block.item)
  }

  for (const piece of pieces) {
    context.globalAlpha = piece.life
    context.fillStyle = rowColor(piece.row)
    const [width, height] = [PIECE.width * piece.life, PIECE.height * piece.life]
    context.fillRect(piece.x - width / 2, piece.y - height / 2, width, height)
  }
  context.globalAlpha = 1

  context.fillStyle = paddleColor(game)
  context.beginPath()
  context.roundRect(game.paddle.x, PADDLE.y, game.paddle.width, PADDLE.height, PADDLE.height / 2)
  context.fill()

  if (game.phase === 'playing') {
    for (const item of game.items) drawItem(context, item)
    context.fillStyle = NARROW
    for (const { x, y } of game.shots) {
      context.beginPath()
      context.roundRect(x, y, SHOT.width, SHOT.height, SHOT.width / 2)
      context.fill()
    }
  }

  if (game.phase === 'ready' || game.phase === 'playing') {
    game.walls.forEach(drawWall)
    if (game.enemy) drawEnemy(game.enemy)
    context.fillStyle = ballColor(game)
    for (const { x, y } of game.balls) {
      context.beginPath()
      context.arc(x, y, BALL.radius, 0, Math.PI * 2)
      context.fill()
    }
  }

  comboView.drawFront(context)
  if (popup) drawPopup(popup)
  if (notice) drawPopup(notice)

  const button = usesTouch ? 'タップ' : 'クリックかスペースキー'
  if (game.phase === 'ready') drawMessage(null, `${button}で発射`)
  if (game.phase === 'cleared') drawMessage(`${game.stage + 1}面クリア！`, `${button}で次の面へ`)
  if (game.phase === 'completed') {
    drawMessage('全面クリア！', `${button}でもう一度`)
    const bonus = `ボーナス ${BONUS_PER_LIFE} × 残り ${game.lives} = ${BONUS_PER_LIFE * game.lives}`
    drawText(bonus, FIELD.width / 2, 430, '600 18px', TEXT, 'center')
  }
  if (game.phase === 'over') drawMessage('ゲームオーバー', `${button}でもう一度`)
  if ((game.phase === 'completed' || game.phase === 'over') && isNewBest(best)) {
    drawText('最高得点を更新！', FIELD.width / 2, 300, '600 20px', WIDE, 'center')
  }
  if (paused) drawMessage('一時停止中', `${button}で再開`)
}

function fade(popup: Popup | null, seconds: number): Popup | null {
  return popup && popup.life > seconds ? { ...popup, life: popup.life - seconds } : null
}

/** 「遊び方」のアイテムの絵を、ゲームの中と同じ形で描く。 */
for (const canvas of document.querySelectorAll<HTMLCanvasElement>('canvas[data-item]')) {
  const context = canvas.getContext('2d')!
  context.scale(canvas.width / 40, canvas.height / 20)
  drawCapsule(context, canvas.dataset.item as ItemKind, 0, 0)
}

let previous = performance.now()

function frame(now: number) {
  // 別のタブから戻ったときに一気に動かないよう、1回に進める時間を抑える
  const seconds = Math.min((now - previous) / 1000, 0.05)
  previous = now
  pieces = movePieces(pieces, seconds)
  popup = fade(popup, seconds)
  notice = fade(notice, seconds)
  if (!paused) update(advance(game, directionFromKeys(keys.left, keys.right), seconds))
  if (!paused) comboView.move(seconds, game.phase === 'playing' ? game.balls : [])
  draw()
  requestAnimationFrame(frame)
}

new ResizeObserver(resize).observe(canvas)
resize()
requestAnimationFrame(frame)
