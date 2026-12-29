import { FIRST_FOOD, placeFood } from './food.ts'
import { scoreOf, stepSecondsOf } from './score.ts'
import { BOARD, createSnake, hitsBody, isEating, isOutside, stepSnake, turnSnake } from './snake.ts'
import type { Cell, Direction } from './snake.ts'
import { swipeDirection } from './swipe.ts'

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

let snake = createSnake()
let food: Cell | null = FIRST_FOOD
/** ready: 最初の矢印キーを待っている、over: 当たって終わった、cleared: 盤面を埋めつくした */
let state: 'ready' | 'playing' | 'over' | 'cleared' = 'ready'
/** 前に1マス進んでからの時間（秒）。 */
let elapsed = 0

function restart() {
  if (state !== 'over' && state !== 'cleared') return
  snake = createSnake()
  food = FIRST_FOOD
  state = 'ready'
}

function turn(direction: Direction) {
  // 終わったあとの曲がる操作ではやり直さない。曲がろうとした操作で結果が消えるのを防ぐ
  if (state === 'ready') state = 'playing'
  if (state === 'playing') snake = turnSnake(snake, direction)
}

window.addEventListener('keydown', (event) => {
  // Alt+← の「戻る」など、ブラウザの操作は妨げない
  if (event.altKey || event.ctrlKey || event.metaKey) return
  if (event.key === ' ') {
    event.preventDefault()
    restart()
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
/** 結果の画面が出てから盤面に触れ、まだスワイプしていないか。そのまま離したらやり直す。 */
let tapping = false

// ヘビが指で隠れないように、盤面の外でもスワイプを受け付ける
window.addEventListener('pointerdown', (event) => {
  if (!event.isPrimary) return
  tapping = event.target === canvas && (state === 'over' || state === 'cleared')
  if (event.pointerType !== 'mouse') swipeStart = { x: event.clientX, y: event.clientY }
})
window.addEventListener('pointermove', (event) => {
  if (!swipeStart || !event.isPrimary) return
  const direction = swipeDirection(event.clientX - swipeStart.x, event.clientY - swipeStart.y)
  if (!direction) return
  tapping = false
  turn(direction)
  // 指を離さずに、続けて次の向きへ曲がれるようにする
  swipeStart = { x: event.clientX, y: event.clientY }
})
window.addEventListener('pointerup', (event) => {
  if (!event.isPrimary) return
  swipeStart = null
  // スワイプの直後のタップでは click が届かないことがあるので、離したときに自分で判定する
  if (tapping) restart()
  tapping = false
})
window.addEventListener('pointercancel', (event) => {
  if (!event.isPrimary) return
  swipeStart = null
  tapping = false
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

function drawText(text: string, y: number, font: string, color: string) {
  context.fillStyle = color
  context.font = `${font} -apple-system, 'Hiragino Sans', 'Yu Gothic UI', 'Noto Sans JP', sans-serif`
  context.textAlign = 'center'
  context.fillText(text, WIDTH / 2, y)
}

function drawResult(title: string) {
  // どこに当たったかが見えるように、盤面は薄く残す
  context.fillStyle = 'rgb(255 255 255 / 0.85)'
  context.fillRect(0, 0, WIDTH, HEIGHT)
  drawText(title, HEIGHT / 2 - 32, 'bold 32px', '#22304a')
  drawText(`得点 ${scoreOf(snake)}（長さ ${snake.cells.length}）`, HEIGHT / 2 + 8, '20px', '#22304a')
  drawText(touch.matches ? 'タップでやり直す' : 'スペースキーかクリックでやり直す', HEIGHT / 2 + 48, '18px', '#5b6b86')
}

function draw() {
  context.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0)
  context.clearRect(0, 0, WIDTH, HEIGHT)
  drawBoard()
  drawFood()
  drawSnake()

  scoreText.textContent = `得点 ${scoreOf(snake)}`
  if (state === 'ready') drawText(touch.matches ? 'スワイプでスタート' : '矢印キーでスタート', HEIGHT / 3, '18px', '#5b6b86')
  if (state === 'over') drawResult('ゲームオーバー')
  if (state === 'cleared') drawResult('クリア！')
}

function step() {
  const next = stepSnake(snake, food)
  if (isOutside(next) || hitsBody(next)) {
    // 当たる直前の姿を残す
    state = 'over'
    return
  }
  snake = next
  if (isEating(snake.cells[0], food)) {
    food = placeFood(snake, Math.random())
    if (!food) state = 'cleared'
  }
}

let previous = performance.now()

function frame(now: number) {
  // 別のタブから戻ったときに一気に動かないよう、1回に進める時間を抑える
  const seconds = Math.min((now - previous) / 1000, 0.05)
  previous = now
  elapsed = state === 'playing' ? elapsed + seconds : 0
  const stepSeconds = stepSecondsOf(snake)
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
