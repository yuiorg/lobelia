import { BALL } from './ball.ts'
import { createBest, isNewBest, updateBest } from './best.ts'
import { BLOCK } from './blocks.ts'
import { eventsBetween } from './events.ts'
import { BONUS_PER_LIFE, advance, createGame, placePaddle, press } from './game.ts'
import type { Game, Phase } from './game.ts'
import { ITEM } from './item.ts'
import type { Item } from './item.ts'
import { FIELD, PADDLE, centerPaddle, directionFromKeys, dragPaddle } from './paddle.ts'
import { PIECE, breakBlock, movePieces } from './pieces.ts'
import type { Piece } from './pieces.ts'
import { playSound } from './sound.ts'
import { STAGES } from './stages.ts'
import { load, save } from '../../src/storage.ts'
import { unlockSound } from '../../src/sound.ts'

const main = document.querySelector('main')!
const canvas = document.querySelector<HTMLCanvasElement>('#game')!
const soundButton = document.querySelector<HTMLButtonElement>('#sound')!
const context = canvas.getContext('2d')!

/** 上の段から順に使う色。 */
const ROW_COLORS = ['#6a5acd', '#3d8fd6', '#1f9e96', '#6fa83a', '#d9a21b', '#c9557f']
const PADDLE_COLOR = '#2f6fc4'
/** アイテムと、伸びている間のバーの色。 */
const WIDE = '#17804f'
const TEXT = '#22304a'
const TEXT_MUTED = '#5b6b86'
const FONT = "-apple-system, 'Hiragino Sans', 'Yu Gothic UI', 'Noto Sans JP', sans-serif"

const keys = { left: false, right: false }
let game = createGame()
/** 飛び散っている途中のかけら。 */
let pieces: Piece[] = []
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

/** 次の状態に変え、その間に起きたことに音と演出を付ける。 */
function update(next: Game) {
  for (const event of eventsBetween(game, next)) {
    if (soundOn) playSound(event)
    if (event.type === 'break' && !reducedMotion.matches) pieces.push(...breakBlock(event.block, Math.random))
  }
  if (next.score !== game.score) {
    const previousBest = best.best
    best = updateBest(best, game.score, next.score)
    // 途中で閉じても残るように、終わるのを待たずに保存する
    if (best.best > previousBest) save(BEST_KEY, String(best.best))
  }
  game = next
}

// 戻ってきたときに、いきなりボールが動き出さないようにする
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.phase === 'playing') paused = true
})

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
    // 音のボタンをキーで選んでいるときは、ボタンの操作にする
    if (event.target === soundButton) return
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

/** 左右に伸びる矢印の付いたカプセル。 */
function drawItem({ x, y }: Item) {
  const middle = y + ITEM.height / 2
  const [left, right] = [x + 9, x + ITEM.width - 9]
  context.fillStyle = WIDE
  context.beginPath()
  context.roundRect(x, y, ITEM.width, ITEM.height, ITEM.height / 2)
  context.fill()
  context.strokeStyle = '#fff'
  context.lineWidth = 2
  context.beginPath()
  context.moveTo(left + 4, middle - 4)
  context.lineTo(left, middle)
  context.lineTo(left + 4, middle + 4)
  context.moveTo(left, middle)
  context.lineTo(right, middle)
  context.moveTo(right - 4, middle - 4)
  context.lineTo(right, middle)
  context.lineTo(right - 4, middle + 4)
  context.stroke()
}

/** 伸びている間は色を変え、元に戻る前の3秒は、ゆっくり点滅して知らせる。 */
function paddleColor(wideSeconds: number): string {
  if (wideSeconds === 0) return PADDLE_COLOR
  return wideSeconds < 3 && wideSeconds % 0.6 < 0.3 ? PADDLE_COLOR : WIDE
}

function draw() {
  context.setTransform(canvas.width / FIELD.width, 0, 0, canvas.height / FIELD.height, 0, 0)
  context.clearRect(0, 0, FIELD.width, FIELD.height)

  drawText(`得点 ${game.score}`, 16, 34, '600 20px', TEXT, 'left')
  drawText(`最高 ${best.best}`, 16, 56, '14px', TEXT_MUTED, 'left')
  drawText(`${game.stage + 1} / ${STAGES.length} 面`, FIELD.width / 2, 34, '600 20px', TEXT, 'center')
  drawText(`残り ${game.lives}`, FIELD.width - 16, 34, '600 20px', TEXT, 'right')

  for (const block of game.blocks) {
    context.fillStyle = rowColor(block.row)
    context.beginPath()
    context.roundRect(block.x, block.y, BLOCK.width, BLOCK.height, 4)
    context.fill()
  }

  for (const piece of pieces) {
    context.globalAlpha = piece.life
    context.fillStyle = rowColor(piece.row)
    const [width, height] = [PIECE.width * piece.life, PIECE.height * piece.life]
    context.fillRect(piece.x - width / 2, piece.y - height / 2, width, height)
  }
  context.globalAlpha = 1

  context.fillStyle = paddleColor(game.wideSeconds)
  context.beginPath()
  context.roundRect(game.paddle.x, PADDLE.y, game.paddle.width, PADDLE.height, PADDLE.height / 2)
  context.fill()

  if (game.phase === 'playing') game.items.forEach(drawItem)

  if (game.phase === 'ready' || game.phase === 'playing') {
    context.fillStyle = '#e8743b'
    context.beginPath()
    context.arc(game.ball.x, game.ball.y, BALL.radius, 0, Math.PI * 2)
    context.fill()
  }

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

let previous = performance.now()

function frame(now: number) {
  // 別のタブから戻ったときに一気に動かないよう、1回に進める時間を抑える
  const seconds = Math.min((now - previous) / 1000, 0.05)
  previous = now
  pieces = movePieces(pieces, seconds)
  if (!paused) update(advance(game, directionFromKeys(keys.left, keys.right), seconds))
  draw()
  requestAnimationFrame(frame)
}

new ResizeObserver(resize).observe(canvas)
resize()
requestAnimationFrame(frame)
