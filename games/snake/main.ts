import { parseBest } from '../../src/best.ts'
import { bestKey } from './best.ts'
import { advanceBites, crumbsOf, progressOf } from './bites.ts'
import type { Bite } from './bites.ts'
import { FIRST_FOOD, placeFood } from './food.ts'
import { FOOD_SCORE, eatenCount, scoreOf, stepSecondsOf } from './score.ts'
import type { Speed } from './score.ts'
import { BOARD, createSnake, flipSnake, hitsBody, isEating, isOpposite, isOutside, stepSnake, turnSnake } from './snake.ts'
import type { Cell, Direction } from './snake.ts'
import { playSound } from './sound.ts'
import type { SoundEvent } from './sound.ts'
import { hitsWall, wallCells } from './stages.ts'
import type { Stage } from './stages.ts'
import { unlockSound } from '../../src/sound.ts'
import { swipeDirection } from '../../src/swipe.ts'
import { setUpHelp } from '../../src/help.ts'

/** 1マスの大きさ。表示の大きさが変わっても、この座標で描く。 */
const CELL = 24
const WIDTH = BOARD.columns * CELL
const HEIGHT = BOARD.rows * CELL

const KEYS: Partial<Record<string, Direction>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
}

const canvas = document.querySelector<HTMLCanvasElement>('#game')!
const context = canvas.getContext('2d')!
const scoreText = document.querySelector<HTMLElement>('#score')!
const bestText = document.querySelector<HTMLElement>('#best')!
const controls = document.querySelector<HTMLElement>('.controls')!
/** 速さと面の選択。 */
const choices = controls.querySelectorAll('fieldset')
const pauseButton = document.querySelector<HTMLButtonElement>('#pause')!
const soundButton = document.querySelector<HTMLButtonElement>('#sound')!

let snake = createSnake()
let food: Cell | null = FIRST_FOOD
/** ready: 最初の矢印キーを待っている、over: 当たって終わった、cleared: 盤面を埋めつくした */
type State = 'ready' | 'playing' | 'paused' | 'over' | 'cleared'
let state: State = 'ready'
let speed: Speed = 'normal'
let stage: Stage = 'open'
let walls = wallCells(stage)
/** 前に1マス進んでからの時間（秒）。 */
let elapsed = 0
/** 表示している途中の、食べたときの演出。 */
let bites: Bite[] = []

const SOUND_KEY = 'snake-sound'

/** 保存が禁止されているブラウザでは、読み書きが失敗する。そのときは保存なしで遊べるようにする。 */
function load(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // 保存できなくても、開いている間は使える
  }
}

/** 今の速さと面での最高得点。 */
let best = parseBest(load(bestKey(speed, stage)))
/** 今のゲームで最高得点を更新したか。 */
let isNewBest = false

function updateBest() {
  const score = scoreOf(snake)
  if (score <= best) return
  best = score
  isNewBest = true
  // 途中で閉じても残るように、更新するたびに保存する。別のタブで出した、より高い得点は消さない
  const key = bestKey(speed, stage)
  if (score > parseBest(load(key))) save(key, String(score))
}

let soundOn = load(SOUND_KEY) !== 'off'

function showSound() {
  soundButton.textContent = soundOn ? '音 オン' : '音 オフ'
  soundButton.setAttribute('aria-pressed', String(soundOn))
}
showSound()

function toggleSound() {
  soundOn = !soundOn
  showSound()
  if (soundOn) unlockSound()
  save(SOUND_KEY, soundOn ? 'on' : 'off')
}

function sound(event: SoundEvent) {
  if (soundOn) playSound(event)
}

// 指では、触れたときではなく離したときに、音を鳴らしてよい操作とみなされる
for (const type of ['keydown', 'pointerdown', 'pointerup']) {
  // 音がオフの間は、スマホで流している音楽などを止めないように、何もしない
  window.addEventListener(type, () => soundOn && unlockSound(), true)
}

/** 動きを減らす設定の人には、食べたときの演出を出さない。 */
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

function setState(next: State) {
  state = next
  const inGame = state === 'playing' || state === 'paused'
  for (const choice of choices) choice.disabled = inGame
  pauseButton.disabled = !inGame
  pauseButton.textContent = state === 'paused' ? '再開' : '一時停止'
  // 使えなくした部品に焦点が残ると、キー操作が届かないブラウザがある
  if (document.activeElement?.matches(':disabled')) (document.activeElement as HTMLElement).blur()
}

function restart() {
  snake = createSnake()
  food = FIRST_FOOD
  bites = []
  // 保存できないブラウザでは、開いている間の最高得点を残す
  best = Math.max(best, parseBest(load(bestKey(speed, stage))))
  isNewBest = false
  setState('ready')
}

function togglePause() {
  if (state === 'playing') setState('paused')
  else if (state === 'paused') setState('playing')
}

/** スペースキー。終わったあとはやり直し、遊んでいる間は一時停止と再開を切り替える。 */
function pressSpace() {
  if (state === 'over' || state === 'cleared') restart()
  else togglePause()
}

function pauseIfPlaying() {
  if (state === 'playing') setState('paused')
}

// 別の画面やタブへ移ったら、見ていない間に進まないように止める
window.addEventListener('blur', pauseIfPlaying)
setUpHelp({ onOpen: pauseIfPlaying })
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseIfPlaying()
})

function turn(direction: Direction) {
  // 終わったあとの曲がる操作ではやり直さない。曲がろうとした操作で結果が消えるのを防ぐ
  if (state === 'ready') {
    // 最初に後ろを選んだら、向きを変えてから進む
    if (isOpposite(snake.direction, direction)) snake = flipSnake(snake)
    setState('playing')
  }
  if (state === 'playing') snake = turnSnake(snake, direction)
}

window.addEventListener('keydown', (event) => {
  // Alt+← の「戻る」など、ブラウザの操作は妨げない
  if (event.altKey || event.ctrlKey || event.metaKey) return
  const target = event.target
  // キーボードで速さや面を選んでいる間は、矢印キーとスペースキーを選ぶ操作に使う
  if (target instanceof HTMLInputElement) return
  if (event.key === ' ') {
    // ボタンの上では、ボタンを押す操作に任せる
    if (target instanceof HTMLButtonElement) return
    event.preventDefault()
    if (!event.repeat) pressSpace()
    return
  }
  const direction = KEYS[event.key]
  if (!direction) return
  // ページが動かないようにする
  event.preventDefault()
  // やり直した直後に、押したままのキーで動き出さないようにする
  if (event.repeat) return
  turn(direction)
})

/** スワイプの始点。指が触れていない間は null。 */
let swipeStart: { x: number; y: number } | null = null
/** 触れた場所。スワイプせずに同じ場所で離したら、タップとみなす。 */
let tapTarget: EventTarget | null = null

/**
 * タップを受け取る。スワイプの直後のタップでは click が届かないことがあるので、離したときに自分で判定する。
 */
function tap(target: EventTarget | null) {
  if (target === canvas) pressSpace()
  else if (target === pauseButton) togglePause()
  else if (target === soundButton) toggleSound()
  else if (target instanceof HTMLLabelElement) choose(target.querySelector('input')!)
}

function choose(input: HTMLInputElement) {
  // 遊んでいる間は変えられない
  if (input.matches(':disabled')) return
  input.checked = true
  if (input.value === speed || input.value === stage) return
  if (input.name === 'speed') speed = input.value as Speed
  else stage = input.value as Stage
  walls = wallCells(stage)
  best = parseBest(load(bestKey(speed, stage)))
  // 終わったあとに変えたら、新しい組み合わせですぐに始められるようにする
  if (state !== 'ready') restart()
}

// キーボードで選んだとき。戻る操作などで、前に選んだものをブラウザが復元したときにも合わせる
controls.addEventListener('change', (event) => choose(event.target as HTMLInputElement))
window.addEventListener('pageshow', () => controls.querySelectorAll<HTMLInputElement>('input:checked').forEach(choose))

pauseButton.addEventListener('click', (event) => {
  // detail が 0 なのはキーボードで押したとき。指とマウスは tap で受け取る
  if (event.detail === 0) togglePause()
})
soundButton.addEventListener('click', (event) => {
  if (event.detail === 0) toggleSound()
})
controls.addEventListener('click', (event) => {
  // 指やマウスで押した部品に焦点が残ると、次の矢印キーで選択が変わってしまう
  if (event.detail > 0) (document.activeElement as HTMLElement | null)?.blur()
})

// ヘビが指で隠れないように、盤面の外でもスワイプを受け付ける
window.addEventListener('pointerdown', (event) => {
  if (!event.isPrimary) return
  // 遊んでいる間に盤面に触れた指を、終わったあとに離しても、やり直さない
  const ignored = event.button !== 0 || (event.target === canvas && state === 'playing')
  tapTarget = ignored ? null : event.target
  if (event.pointerType !== 'mouse') swipeStart = { x: event.clientX, y: event.clientY }
})
window.addEventListener('pointermove', (event) => {
  if (!swipeStart || !event.isPrimary) return
  const direction = swipeDirection(event.clientX - swipeStart.x, event.clientY - swipeStart.y)
  if (!direction) return
  tapTarget = null
  turn(direction)
  // 指を離さずに、続けて次の向きへ曲がれるようにする
  swipeStart = { x: event.clientX, y: event.clientY }
})
window.addEventListener('pointerup', (event) => {
  if (!event.isPrimary) return
  swipeStart = null
  if (event.target === tapTarget) tap(tapTarget)
  tapTarget = null
})
window.addEventListener('pointercancel', (event) => {
  if (!event.isPrimary) return
  swipeStart = null
  tapTarget = null
})

/** 主な操作が指の端末か。案内の文を変える。 */
const touch = window.matchMedia('(pointer: coarse)')

/** 高解像度の画面でもぼやけないように、表示の大きさに合わせて描く。 */
function resize() {
  const scale = window.devicePixelRatio || 1
  canvas.width = Math.round(canvas.clientWidth * scale)
  canvas.height = Math.round(canvas.clientHeight * scale)
}

const centerOf = (cell: Cell) => ({ x: (cell.x + 0.5) * CELL, y: (cell.y + 0.5) * CELL })

function drawBoard() {
  // 1マスおきに薄く塗り、距離を数えやすくする
  context.fillStyle = '#f3f7fc'
  for (let y = 0; y < BOARD.rows; y++) {
    for (let x = y % 2; x < BOARD.columns; x += 2) context.fillRect(x * CELL, y * CELL, CELL, CELL)
  }
}

function drawWalls() {
  context.fillStyle = '#7c8ca8'
  // 1マスずつ塗ると境目に細い線が出るので、まとめて塗る
  context.beginPath()
  for (const { x, y } of walls) context.rect(x * CELL, y * CELL, CELL, CELL)
  context.fill()
}

function drawFood() {
  if (!food) return
  const { x, y } = centerOf(food)
  context.fillStyle = '#e8743b'
  context.beginPath()
  context.arc(x, y, CELL / 2 - 4, 0, Math.PI * 2)
  context.fill()
}

function drawSnake() {
  context.strokeStyle = '#2f6fc4'
  context.lineWidth = CELL - 6
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.beginPath()
  for (const cell of snake.cells) {
    const { x, y } = centerOf(cell)
    context.lineTo(x, y)
  }
  context.stroke()

  // 進む向きが分かるように、頭に目を付ける
  const head = centerOf(snake.cells[0])
  const vertical = snake.direction === 'up' || snake.direction === 'down'
  const forward = snake.direction === 'up' || snake.direction === 'left' ? -3 : 3
  context.fillStyle = '#ffffff'
  for (const side of [-4, 4]) {
    context.beginPath()
    context.arc(head.x + (vertical ? side : forward), head.y + (vertical ? forward : side), 2.5, 0, Math.PI * 2)
    context.fill()
  }
}

function drawBites() {
  for (const bite of bites) {
    const { x, y } = centerOf(bite.cell)
    const progress = progressOf(bite)
    context.globalAlpha = 1 - progress ** 2
    context.fillStyle = '#e8743b'
    for (const { dx, dy, size } of crumbsOf(bite)) {
      context.beginPath()
      context.arc(x + dx * CELL, y + dy * CELL, size * 4, 0, Math.PI * 2)
      context.fill()
    }
    // 盤面の端で食べても、得点が切れないようにする
    const textX = Math.min(Math.max(x, 24), WIDTH - 24)
    const textY = Math.max(y - CELL * (0.8 + progress), 20)
    drawText(`+${FOOD_SCORE}`, textY, 'bold 18px', '#b4511d', textX)
  }
  context.globalAlpha = 1
}

function drawText(text: string, y: number, font: string, color: string, x = WIDTH / 2) {
  context.fillStyle = color
  context.font = `${font} -apple-system, 'Hiragino Sans', 'Yu Gothic UI', 'Noto Sans JP', sans-serif`
  context.textAlign = 'center'
  context.fillText(text, x, y)
}

function drawPanel(title: string, action: string) {
  // どこに当たったかが見えるように、盤面は薄く残す
  context.fillStyle = 'rgb(255 255 255 / 0.85)'
  context.fillRect(0, 0, WIDTH, HEIGHT)
  drawText(title, HEIGHT / 2 - 32, 'bold 32px', '#22304a')
  drawText(`得点 ${scoreOf(snake)}（長さ ${snake.cells.length}）`, HEIGHT / 2 + 8, '20px', '#22304a')
  if (isNewBest && state !== 'paused') drawText('最高得点を更新！', HEIGHT / 2 - 80, 'bold 20px', '#b4511d')
  drawText(`${touch.matches ? 'タップ' : 'スペースキーかクリック'}で${action}`, HEIGHT / 2 + 48, '18px', '#5b6b86')
}

function draw() {
  context.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0)
  context.clearRect(0, 0, WIDTH, HEIGHT)
  drawBoard()
  drawWalls()
  drawFood()
  drawSnake()
  drawBites()

  scoreText.textContent = `得点 ${scoreOf(snake)}`
  bestText.textContent = `最高 ${best}`
  if (state === 'ready') drawText(touch.matches ? 'スワイプでスタート' : '矢印キーでスタート', HEIGHT * 0.42, '18px', '#5b6b86')
  if (state === 'paused') drawPanel('一時停止中', '再開')
  if (state === 'over') drawPanel('ゲームオーバー', 'やり直す')
  if (state === 'cleared') drawPanel('クリア！', 'やり直す')
}

function step() {
  const next = stepSnake(snake, food)
  if (isOutside(next) || hitsBody(next) || hitsWall(next.cells[0], walls)) {
    // 当たる直前の姿を残す
    setState('over')
    sound({ type: 'over' })
    return
  }
  snake = next
  if (isEating(snake.cells[0], food)) {
    updateBest()
    if (!reducedMotion.matches) bites.push({ cell: snake.cells[0], age: 0 })
    food = placeFood(snake, walls, Math.random())
    if (food) {
      sound({ type: 'eat', count: eatenCount(snake) })
    } else {
      setState('cleared')
      sound({ type: 'cleared' })
    }
  }
}

let previous = performance.now()

function frame(now: number) {
  // 別のタブから戻ったときに一気に動かないよう、1回に進める時間を抑える
  const seconds = Math.min((now - previous) / 1000, 0.05)
  previous = now
  if (state !== 'paused') bites = advanceBites(bites, seconds)
  elapsed = state === 'playing' ? elapsed + seconds : 0
  const stepSeconds = stepSecondsOf(snake, speed)
  if (elapsed >= stepSeconds) {
    elapsed -= stepSeconds
    step()
  }
  draw()
  requestAnimationFrame(frame)
}

new ResizeObserver(resize).observe(canvas)
resize()
requestAnimationFrame(frame)
