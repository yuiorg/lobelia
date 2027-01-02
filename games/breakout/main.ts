import { BALL, FLOOR_Y } from './ball.ts'
import { createBest, updateBest } from './best.ts'
import { BLOCK } from './blocks.ts'
import { comboBonus } from './combo.ts'
import { drawClearTitle } from './clearTitle.ts'
import { createComboView } from './comboView.ts'
import { ENEMY, SHOT } from './enemy.ts'
import type { Enemy } from './enemy.ts'
import type { GameEvent } from './events.ts'
import { BONUS_PER_LIFE, advance, createGame, placePaddle, press } from './game.ts'
import type { Game, Phase } from './game.ts'
import { ITEM_COLORS, drawCapsule, drawMystery } from './icons.ts'
import { ITEM } from './item.ts'
import type { ItemKind } from './item.ts'
import { FIELD, PADDLE, centerPaddle, directionFromKeys, dragPaddle } from './paddle.ts'
import { PIECE, breakBlock, movePieces } from './pieces.ts'
import type { Piece } from './pieces.ts'
import { playSound } from './sound.ts'
import { STAGES } from './stages.ts'
import { WALL } from './wall.ts'
import type { Wall } from './wall.ts'
import { load, save } from '../../src/storage.ts'
import { setUpEnding } from '../../src/ending.ts'
import { bonusNotes, lifeBonusAt, resultAt } from '../../src/lifeBonus.ts'
import { BONUS_SPOT, drawLifeBonus } from '../../src/lifeBonusView.ts'
import { recordPlay } from '../../src/records.ts'
import type { RecordBook, Records } from '../../src/records.ts'
import { setUpRecords } from '../../src/recordsView.ts'
import { playNotes, unlockSound } from '../../src/sound.ts'
import { setUpHelp } from '../../src/help.ts'
import { drawBadge, drawIcon } from '../../src/icons.ts'
import type { Icon } from '../../src/icons.ts'
import { fillIcons, showSound } from '../../src/signs.ts'

fillIcons()

const main = document.querySelector('main')!
const canvas = document.querySelector<HTMLCanvasElement>('#game')!
const prompt = document.querySelector<HTMLElement>('#prompt')!
const soundButton = document.querySelector<HTMLButtonElement>('#sound')!
const context = canvas.getContext('2d')!
const panel = setUpEnding(document.querySelector<HTMLElement>('#panel')!, { sound: () => soundOn })

/** 上の段から順に使う色。 */
const ROW_COLORS = ['#6a5acd', '#3d8fd6', '#1f9e96', '#6fa83a', '#d9a21b', '#c9557f']
const PADDLE_COLOR = '#2f6fc4'
const BALL_COLOR = '#e8743b'
/** 伸びている間のバーの色。 */
const WIDE = ITEM_COLORS.wide
/** 敵の弾と、縮んでいる間のバーの色。 */
const NARROW = '#c0392b'
const TEXT = '#22304a'
const TEXT_MUTED = '#5b6b86'
const FONT = "-apple-system, 'Hiragino Sans', 'Yu Gothic UI', 'Noto Sans JP', sans-serif"

type Popup = { text: string; x: number; y: number; life: number }

const keys = { left: false, right: false }
let game = createGame()
/** 飛び散っている途中のかけら。 */
let pieces: Piece[] = []
/** 広がっている途中の爆発。 */
let blasts: { x: number; y: number; life: number }[] = []
/** 壊した場所に浮かべる、得点の数字。life は 1 から始まり、0 になると消える。 */
let popup: Popup | null = null
/** 取ったアイテムの絵。何を取ったか分かるように、バーの上に大きく見せる。 */
let notice: { kind: ItemKind; x: number; y: number; life: number } | null = null
/** 今の場面になってからの秒数。クリアの文字を動かすのに使う。 */
let phaseSeconds = 0
/** 終わったゲームを加えた記録と、その順位。 */
let played: { records: Records; rank: number } = { records: { best: [], recent: [] }, rank: -1 }
/** 別のタブやアプリへ移って、止めているところ。 */
let paused = false
/** 画面の説明を、指とマウスのどちら向けにするか。最後に使ったほうに合わせる。 */
let usesTouch = window.matchMedia('(pointer: coarse)').matches

const SOUND_KEY = 'breakout-sound'
const BEST_KEY = 'breakout-best'

let soundOn = load(SOUND_KEY) !== 'off'
let best = createBest(load(BEST_KEY))

/** 遊んでいる間に最高得点を書き換えるので、始めたときの最高得点を渡す。 */
const recordBook = (): RecordBook => ({ key: 'breakout-records', oldBest: best.before })

showSound(soundButton, soundOn)

soundButton.addEventListener('click', (event) => {
  soundOn = !soundOn
  showSound(soundButton, soundOn)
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
  if (event.type !== 'break' || event.combo < 2) return null
  const { x, y } = event.block
  return { text: `+${comboBonus(event.combo)}`, x: x + BLOCK.width / 2, y, life: 1 }
}

/** 次の状態に変え、その間に起きたことに音と演出を付ける。 */
function update(next: Game) {
  if (soundOn) {
    // 爆発で一度に何個も壊れたときは、同じ種類の音を重ねず、最後の1つだけ鳴らす
    for (const event of new Map(next.events.map((event) => [event.type, event])).values()) playSound(event)
  }
  for (const event of next.events) {
    popup = popupFor(event) ?? popup
    if (event.type === 'catch') {
      notice = { kind: event.kind, x: next.paddle.x + next.paddle.width / 2, y: PADDLE.y - 32, life: 1.2 }
    }
    if (event.type === 'break') {
      comboView.hit(event.combo, event.block.x + BLOCK.width / 2, event.block.y + BLOCK.height / 2)
    }
    if (reducedMotion.matches) continue
    if (event.type === 'break') pieces.push(...breakBlock(event.block, Math.random))
    if (event.type === 'blast') blasts.push({ x: event.x, y: event.y, life: 1 })
    if (event.type === 'defeat') pieces.push(...breakBlock({ ...event.enemy, row: 0, score: 0, hasItem: false }, Math.random))
  }
  if (next.phase !== 'playing') comboView.clear()
  if (next.score !== game.score) {
    const previousBest = best.best
    best = updateBest(best, game.score, next.score)
    // 途中で閉じても残るように、終わるのを待たずに保存する
    if (best.best > previousBest) save(BEST_KEY, String(best.best))
  }
  const changed = next.phase !== game.phase
  game = next
  if (!changed) return
  phaseSeconds = 0
  if (game.phase === 'cleared' || game.phase === 'completed') comboView.celebrate(game.phase === 'completed')
  else comboView.endParty()
  if (isFinished()) played = recordPlay(recordBook(), game.score)
}

const isFinished = () => game.phase === 'over' || game.phase === 'completed'
/** 終わったあとに得点に変えるボールの数。 */
const bonusBalls = () => (game.phase === 'completed' ? game.lives : 0)
const bonusValues = () => Array<number>(bonusBalls()).fill(BONUS_PER_LIFE)
const ending = () => lifeBonusAt(bonusValues(), phaseSeconds)

/** 終わったあとの演出を進め、ボールが着くたびに音と火花を付ける。 */
function advanceEnding(seconds: number) {
  const before = ending()
  phaseSeconds += seconds
  if (!isFinished()) return
  const after = ending()
  if (after.arrived > before.arrived) {
    if (soundOn) playNotes(bonusNotes(after.arrived))
    comboView.spark(BONUS_SPOT.x, BONUS_SPOT.y)
  }
  if (after.part === 'result' && before.part !== 'result') showResult()
}

function showResult() {
  // ボーナスの途中で飛ばしても、花火が結果に重ならないようにする
  comboView.endParty()
  const cleared = game.phase === 'completed'
  const title = document.querySelector('#panel-title')!
  title.textContent = cleared ? '全面クリア！' : 'ゲームオーバー'
  title.classList.toggle('good', cleared)
  // 余韻はゲームの画面で見せたので、すぐに数え始める
  panel.start(0, {
    label: '今回の得点',
    score: game.score,
    details: cleared ? [[`残りのボール ${game.lives}個`, `+${BONUS_PER_LIFE * game.lives}`]] : [],
    ...played,
    speak: (score) => `${score}点`,
  })
}

function pauseIfPlaying() {
  if (game.phase === 'playing') paused = true
}

// 戻ってきたときに、いきなりボールが動き出さないようにする
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseIfPlaying()
})
setUpHelp({ onOpen: pauseIfPlaying })
setUpRecords(() => [{ book: recordBook() }], { speak: (score) => `${score}点` }, { onOpen: pauseIfPlaying })

function pressButton() {
  if (paused) {
    paused = false
    return
  }
  if (isFinished()) {
    // 結果の画面は、「もう一度」を押すまで出しておく
    if (ending().part === 'result') return
    // 演出の途中なら、結果の画面まで飛ばすだけにする
    phaseSeconds = resultAt(bonusBalls())
    showResult()
    return
  }
  goOn()
}

document.querySelector('#again')!.addEventListener('click', () => {
  panel.close()
  goOn()
})

/** 発射するか、次の面や次のゲームへ進む。 */
function goOn() {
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

for (const target of [canvas, prompt]) {
  // 指の操作は、下の main でまとめて受け取る
  target.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'touch') return
    usesTouch = false
    pressButton()
  })
}

/** 指がこの距離（画面の px）より動いたら、タップではなくバーの操作とみなす。 */
const TAP_DISTANCE = 10

/** 発射待ちで、指がこの距離（画面の px）だけ左右に動いたら発射する。 */
const LAUNCH_DISTANCE = 24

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
  // ボールを落としたときに置いたままだった指では発射せず、置き直すのを待つ
  if (game.phase === 'ready' && finger.phase === 'ready' && Math.abs(x - finger.startX) > LAUNCH_DISTANCE) {
    pressButton()
    finger.phase = game.phase
  }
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

/** 押して進む場面で、画面の下に出す案内。指には、押す場所も伝える。 */
function promptText(): string {
  const button = usesTouch ? 'ここをタップして' : 'クリックかスペースキーで'
  if (paused) return `${button}再開`
  // 指では、バーを動かすとそのまま発射する
  if (game.phase === 'ready') return usesTouch ? '指で左右に動かす' : `${button}発射`
  return game.phase === 'cleared' ? `${button}次の面へ` : ''
}

function drawTitle(text: string, y: number, size: number) {
  const still = reducedMotion.matches
  drawClearTitle(context, text, { x: FIELD.width / 2, y, size, font: FONT, seconds: phaseSeconds, still })
}

/** 画面の中央の大きな絵。 */
function drawSign(icon: Icon, color: string) {
  drawBadge(context, icon, FIELD.width / 2, 330, color, 44)
}

/** 左からボールの絵で、残りの数を見せる。右端が x。多いときは数字にする。 */
function drawLives(lives: number, x: number, y: number) {
  if (lives > 5) {
    drawText(`×${lives}`, x, y + 7, '600 20px', TEXT, 'right')
    x -= context.measureText(`×${lives}`).width + 4
  }
  context.fillStyle = BALL_COLOR
  for (let i = 0; i < (lives > 5 ? 1 : lives); i++) {
    context.beginPath()
    context.arc(x - 7 - i * 19, y, 7, 0, Math.PI * 2)
    context.fill()
  }
}

/** 面の数だけ点を並べ、消した面は塗り、今の面は大きくする。 */
function drawStages(y: number) {
  const done = game.phase === 'cleared' || game.phase === 'completed' ? game.stage + 1 : game.stage
  STAGES.forEach((_, i) => {
    const current = i === game.stage
    context.beginPath()
    context.arc(FIELD.width / 2 + (i - (STAGES.length - 1) / 2) * 19, y, current ? 7 : 4, 0, Math.PI * 2)
    context.fillStyle = i < done || current ? PADDLE_COLOR : '#c9d8ec'
    context.fill()
  })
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

/** 爆発が残っている間は、火の付いた爆弾にする。分身（ghost）は、中を白く抜いて本体と見分ける。 */
function drawBall(x: number, y: number, ghost = false) {
  const bomb = game.blasts > 0
  context.fillStyle = bomb ? ITEM_COLORS.blast : BALL_COLOR
  context.beginPath()
  context.arc(x, y, BALL.radius, 0, Math.PI * 2)
  context.fill()
  if (ghost) {
    context.fillStyle = '#fff'
    context.beginPath()
    context.arc(x, y, BALL.radius - 2.5, 0, Math.PI * 2)
    context.fill()
    return
  }
  if (!bomb) return
  // 残りの回数だけ、火花を出す
  context.fillStyle = '#f2a51f'
  for (let i = 0; i < game.blasts; i++) {
    const angle = ((i - (game.blasts - 1) / 2) * Math.PI) / 4 - Math.PI / 2
    context.beginPath()
    context.arc(x + Math.cos(angle) * 13, y + Math.sin(angle) * 13, 3, 0, Math.PI * 2)
    context.fill()
  }
}

function drawBlast({ x, y, life }: { x: number; y: number; life: number }) {
  const radius = 20 + (1 - life) * 70
  context.globalAlpha = life * 0.7
  context.fillStyle = '#f2a51f'
  context.beginPath()
  context.arc(x, y, radius, 0, Math.PI * 2)
  context.fill()
  context.fillStyle = '#fff3cf'
  context.beginPath()
  context.arc(x, y, radius * 0.55, 0, Math.PI * 2)
  context.fill()
  context.globalAlpha = 1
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
function drawPopup({ text, x, y, life }: Popup) {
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
  drawText(text, left, top, '700 18px', TEXT, 'center')
  context.globalAlpha = 1
}

function draw() {
  context.setTransform(canvas.width / FIELD.width, 0, 0, canvas.height / FIELD.height, 0, 0)
  context.clearRect(0, 0, FIELD.width, FIELD.height)
  const { x: shakeX, y: shakeY } = comboView.offset()
  context.translate(shakeX, shakeY)
  comboView.drawBack(context)

  drawIcon(context, 'star', 27, 27, '#e0a313', 0.85)
  const { launched, counted, part } = isFinished() ? ending() : lifeBonusAt([], 0)
  // ボーナスは、ボールが着くたびに数え上げる
  const score = game.score - bonusBalls() * BONUS_PER_LIFE + counted
  drawText(String(score), 43, 34, '600 20px', TEXT, 'left')
  drawIcon(context, 'crown', 27, 52, TEXT_MUTED, 0.6)
  drawText(String(isFinished() ? Math.max(best.before, score) : best.best), 43, 57, '14px', TEXT_MUTED, 'left')
  drawStages(27)
  drawLives(game.lives - launched, FIELD.width - 16, 27)
  // 結果は、画面に重ねて出す
  if (isFinished() && part === 'result') return

  for (const block of game.blocks) {
    context.fillStyle = rowColor(block.row)
    context.beginPath()
    context.roundRect(block.x, block.y, BLOCK.width, BLOCK.height, 4)
    context.fill()
    if (block.hasItem) drawMystery(context, block.x, block.y, rowColor(block.row))
  }

  for (const piece of pieces) {
    context.globalAlpha = piece.life
    context.fillStyle = rowColor(piece.row)
    const [width, height] = [PIECE.width * piece.life, PIECE.height * piece.life]
    context.fillRect(piece.x - width / 2, piece.y - height / 2, width, height)
  }
  context.globalAlpha = 1

  blasts.forEach(drawBlast)

  if (game.floor) {
    context.fillStyle = ITEM_COLORS.floor
    context.beginPath()
    context.roundRect(4, FLOOR_Y, FIELD.width - 8, 6, 3)
    context.fill()
  }

  context.fillStyle = paddleColor(game)
  context.beginPath()
  context.roundRect(game.paddle.x, PADDLE.y, game.paddle.width, PADDLE.height, PADDLE.height / 2)
  context.fill()

  if (game.phase === 'playing') {
    for (const { kind, x, y } of game.items) drawCapsule(context, kind, x + ITEM.width / 2, y + ITEM.height / 2)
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
    // 分身から先に描き、本体を手前にする
    game.balls.forEach(({ x, y }, i) => i > 0 && drawBall(x, y, true))
    drawBall(game.balls[0].x, game.balls[0].y)
  }

  comboView.drawFront(context)
  if (popup) drawPopup(popup)
  if (notice) {
    const rise = reducedMotion.matches ? 0 : (1.2 - notice.life) * 24
    context.globalAlpha = Math.min(notice.life * 2, 1)
    // 画面の左右からはみ出さないようにする
    const x = Math.min(Math.max(notice.x, 48), FIELD.width - 48)
    drawCapsule(context, notice.kind, x, notice.y - rise, 1.8)
    context.globalAlpha = 1
  }

  if (paused) {
    drawSign('pause', TEXT_MUTED)
  } else if (game.phase === 'cleared') {
    drawTitle('クリア！', 340, 84)
  } else if (game.phase === 'completed') {
    drawTitle('全面クリア！', 190, 68)
    if (part === 'intro') drawSign('trophy', '#c98a06')
    else {
      drawLifeBonus(context, ending(), score, {
        font: FONT,
        text: TEXT,
        muted: TEXT_MUTED,
        accent: '#c2501a',
        label: '残りのボール',
        drawLife: (x, y) => {
          context.fillStyle = BALL_COLOR
          context.beginPath()
          context.arc(x, y, 9, 0, Math.PI * 2)
          context.fill()
        },
        still: reducedMotion.matches,
      })
    }
  } else if (game.phase === 'over') {
    drawIcon(context, 'dizzy', FIELD.width / 2, 330, BALL_COLOR, 4)
  }
}

/** 画面は絵で伝えるので、画面を読み上げる人のために、同じことを文でも持たせる。 */
function describe(): string {
  const states: Record<Phase, string> = {
    ready: '発射待ち',
    playing: 'プレイ中',
    cleared: '面クリア',
    completed: '全面クリア',
    over: 'ゲームオーバー',
  }
  const { stage, score, lives, phase } = game
  const state = paused ? '一時停止中' : states[phase]
  return `ブロック崩しの画面。${state}、${stage + 1} / ${STAGES.length} 面、得点 ${score}、最高 ${best.best}、残り ${lives}`
}

function fade<T extends { life: number }>(shown: T | null, seconds: number): T | null {
  return shown && shown.life > seconds ? { ...shown, life: shown.life - seconds } : null
}

/** 「遊び方」のアイテムの絵を、ゲームの中と同じ形で描く。 */
for (const canvas of document.querySelectorAll<HTMLCanvasElement>('canvas[data-item]')) {
  const context = canvas.getContext('2d')!
  context.scale(canvas.width / BLOCK.width, canvas.width / BLOCK.width)
  const [x, y] = [BLOCK.width / 2, (BLOCK.width * canvas.height) / canvas.width / 2]
  const item = canvas.dataset.item!
  if (item === 'mystery') {
    context.fillStyle = rowColor(0)
    context.beginPath()
    context.roundRect(0, y - BLOCK.height / 2, BLOCK.width, BLOCK.height, 4)
    context.fill()
    drawMystery(context, 0, y - BLOCK.height / 2, rowColor(0))
  } else drawCapsule(context, item as ItemKind, x, y)
}

let previous = performance.now()

function frame(now: number) {
  // 別のタブから戻ったときに一気に動かないよう、1回に進める時間を抑える
  const seconds = Math.min((now - previous) / 1000, 0.05)
  previous = now
  pieces = movePieces(pieces, seconds)
  blasts = blasts.map((blast) => ({ ...blast, life: blast.life - seconds / 0.35 })).filter((blast) => blast.life > 0)
  popup = fade(popup, seconds)
  advanceEnding(seconds)
  notice = fade(notice, seconds)
  if (!paused) update(advance(game, directionFromKeys(keys.left, keys.right), seconds))
  if (!paused) comboView.move(seconds, game.combo, game.phase === 'playing' ? game.balls[0] : null)
  draw()
  const description = describe()
  if (canvas.getAttribute('aria-label') !== description) canvas.setAttribute('aria-label', description)
  const text = promptText()
  // 消えるときは、薄くなる間も同じ文を残す
  if (text && prompt.textContent !== text) prompt.textContent = text
  prompt.classList.toggle('shown', text !== '')
  if (text) prompt.classList.toggle('slide', usesTouch && game.phase === 'ready')
  requestAnimationFrame(frame)
}

new ResizeObserver(resize).observe(canvas)
resize()
requestAnimationFrame(frame)
