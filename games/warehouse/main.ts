import { parseBest } from '../../src/best.ts'
import { recordPlay } from '../../src/records.ts'
import type { RecordBook } from '../../src/records.ts'
import { setUpRecords } from '../../src/recordsView.ts'
import { unlockSound } from '../../src/sound.ts'
import { load, save } from '../../src/storage.ts'
import { swipeDirection } from '../../src/swipe.ts'
import type { Direction } from '../../src/swipe.ts'
import { createGame, play, undo } from './game.ts'
import type { Game } from './game.ts'
import { LEVELS } from './levels.ts'
import { DIRECTIONS, floorOf, isCleared, offset, parseLevel, walkTo } from './rules.ts'
import { formatMoves, resume } from './saved.ts'
import { playSound } from './sound.ts'
import type { SoundEvent } from './sound.ts'
import { setUpHelp } from '../../src/help.ts'
import { icon } from '../../src/icons.ts'
import { fillIcons, showButton, showSign, showSound } from '../../src/signs.ts'

fillIcons()

const element = <T extends HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!
const boardElement = element('board')
const levelText = element('level')
const movesText = element('moves')
const fewestText = element('fewest')
const soundButton = element<HTMLButtonElement>('sound')
const undoButton = element<HTMLButtonElement>('undo')
const restartButton = element<HTMLButtonElement>('restart')
const chooseButton = element<HTMLButtonElement>('choose')
const panel = element('panel')
const panelTitle = element('panel-title')
const panelResult = element('panel-result')
const panelBest = element('panel-best')
const nextButton = element<HTMLButtonElement>('next')
const againButton = element<HTMLButtonElement>('again')
const chooser = element('chooser')
const levelButtons = element('levels')
const closeButton = element<HTMLButtonElement>('close')

/** 続けて歩くときの、1歩ごとの間（ミリ秒）。style.css の --motion より少し長くする。 */
const STEP_MS = 110
/** 指を離さずにいると続けて動き出すまでの時間（ミリ秒）。素早いスワイプでは1歩で止まる長さにする。 */
const HOLD_MS = 350
/** 最後の荷物が入ったのを見せてから、クリアを知らせる。 */
const PANEL_MS = 350

const ARROWS: Partial<Record<string, Direction>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
}

const BOX = `<svg viewBox="0 0 40 40" aria-hidden="true">
  <rect x="3" y="3" width="34" height="34" rx="4" fill="var(--wood)" stroke="var(--edge)" stroke-width="2.500"/>
  <path class="planks" d="M9 9l22 22M31 9L9 31" stroke="var(--edge)" stroke-width="3.500" stroke-linecap="round"/>
  <path class="check" d="M11 21l6 6 12-14" fill="none" stroke="#fff" stroke-width="4.500" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`

const PLAYER = `<svg viewBox="0 0 40 40" aria-hidden="true">
  <ellipse cx="20" cy="35.500" rx="11" ry="2.500" fill="#0002"/>
  <path d="M9 34c0-7 4-10 11-10s11 3 11 10z" fill="#2f6fc4"/>
  <circle cx="20" cy="18" r="11" fill="#ffd9b3" stroke="#22304a" stroke-width="1.500"/>
  <g class="eyes" fill="#22304a"><circle cx="16" cy="19" r="1.800"/><circle cx="24" cy="19" r="1.800"/></g>
  <path d="M9 15a11 11 0 0 1 22 0z" fill="#d9534f" stroke="#22304a" stroke-width="1.500" stroke-linejoin="round"/>
</svg>`

const SOUND_KEY = 'warehouse-sound'
let soundOn = load(SOUND_KEY) !== 'off'

showSound(soundButton, soundOn)

function toggleSound() {
  soundOn = !soundOn
  showSound(soundButton, soundOn)
  if (soundOn) unlockSound()
  save(SOUND_KEY, soundOn ? 'on' : 'off')
}

// 指では、触れたときではなく離したときに、音を鳴らしてよい操作とみなされる
for (const type of ['keydown', 'pointerdown', 'pointerup']) {
  // 音がオフの間は、スマホで流している音楽などを止めないように、何もしない
  window.addEventListener(type, () => soundOn && unlockSound(), true)
}

/** 今の面の、LEVELS の中での順番。 */
let current = 0
let game: Game
/** 「やり直す」を押す前のゲーム。押しまちがえても、「1手戻す」で戻せるようにする。 */
let discarded: Game | null = null

let playerElement: HTMLElement
let boxElements: HTMLElement[] = []

const LEVEL_KEY = 'warehouse-level'
const movesKey = (index: number) => `warehouse-moves-${LEVELS[index].id}`
const bestKey = (index: number) => `warehouse-best-${LEVELS[index].id}`

/** 面ごとの、いちばん少ない手数。まだクリアしていなければ 0。保存が禁止されているブラウザでも、開いている間は残す。 */
const bests = LEVELS.map(() => 0)

/** 保存してある記録を読み直す。別のタブで出した、より良い記録は消さない。 */
function loadBest(index: number): number {
  const records = [bests[index], parseBest(load(bestKey(index)))].filter((moves) => moves > 0)
  bests[index] = records.length > 0 ? Math.min(...records) : 0
  return bests[index]
}

const recordBook = (index: number): RecordBook => ({
  key: `warehouse-records-${LEVELS[index].id}`,
  lowerIsBetter: true,
  oldBest: loadBest(index) || null,
})

function createPiece(className: string, cell: number, content = ''): HTMLElement {
  const piece = document.createElement('div')
  piece.className = className
  piece.innerHTML = content
  place(piece, cell)
  return piece
}

function place(piece: HTMLElement, cell: number) {
  const { width } = game.level
  piece.style.setProperty('--x', String(cell % width))
  piece.style.setProperty('--y', String(Math.floor(cell / width)))
}

/** 面を変えたときに、盤面の部品を作り直す。 */
function build() {
  const { level, state } = game
  boardElement.style.setProperty('--width', String(level.width))
  boardElement.style.setProperty('--height', String(level.height))
  const walls = level.walls.flatMap((wall, cell) => (wall ? [createPiece('cell wall', cell)] : []))
  const floor = floorOf(level).map((cell) => createPiece(`cell floor${level.goals.includes(cell) ? ' goal' : ''}`, cell))
  boxElements = state.boxes.map((cell) => createPiece('box', cell, BOX))
  playerElement = createPiece('player', state.player, PLAYER)
  playerElement.dataset.facing = 'down'
  boardElement.replaceChildren(...floor, ...walls, ...boxElements, playerElement)
}

/** 読み上げでは、盤面を1つの図として、上の行から順に伝える。 */
function describeBoard(): string {
  const { level, state } = game
  const nameOf = (cell: number) => {
    const goal = level.goals.includes(cell)
    if (level.walls[cell]) return '壁'
    if (cell === state.player) return goal ? '人（置き場の上）' : '人'
    if (state.boxes.includes(cell)) return goal ? '置いた荷物' : '荷物'
    return goal ? '置き場' : '空き'
  }
  const rows = Array.from({ length: level.height }, (_, y) => {
    const cells = Array.from({ length: level.width }, (_, x) => nameOf(y * level.width + x))
    return `${y + 1}行目 ${cells.join(' ')}`
  })
  return `盤面。${rows.join('、')}`
}

function render() {
  const { level, moves, state } = game
  for (const piece of [playerElement, ...boxElements]) {
    // 前の動きの途中から次へ動くと斜めに進んでしまうので、先に着かせる
    for (const animation of piece.getAnimations()) animation.finish()
  }
  place(playerElement, state.player)
  state.boxes.forEach((cell, i) => {
    place(boxElements[i], cell)
    boxElements[i].classList.toggle('placed', level.goals.includes(cell))
  })
  boardElement.setAttribute('aria-label', describeBoard())
  showSign(movesText, `${icon('steps')}${moves.length}`, `${moves.length}手`)
  undoButton.disabled = isCleared(level, state) || (moves.length === 0 && !discarded)
}

/** いつ閉じても続きから遊べるように、動くたびに保存する。クリアした面は、次に開いたときにはじめからにする。 */
function saveGame() {
  save(movesKey(current), isCleared(game.level, game.state) ? '' : formatMoves(game))
}

let repeatTimer = 0

/** 押し続けている間や、離れたマスまで歩く間、同じ間隔で繰り返す。繰り返すのは、いつも1つだけ。 */
function repeat(action: () => void, delay: number) {
  stopRepeating()
  repeatTimer = window.setTimeout(() => {
    repeatTimer = window.setInterval(action, STEP_MS)
    action()
  }, delay)
}

function stopRepeating() {
  // setTimeout と setInterval の番号は共通なので、どちらもこれで止まる
  clearTimeout(repeatTimer)
}

/** 前に動いた時刻。キーを押し続けたときに、速く進みすぎないようにする。 */
let movedAt = 0
let panelTimer = 0

/** 動けたら true。 */
function move(direction: Direction): boolean {
  if (!chooser.hidden) return false
  const before = game
  const next = play(game, direction)
  if (isCleared(game.level, game.state)) return false
  playerElement.dataset.facing = direction
  if (!next) return false
  game = next
  discarded = null
  movedAt = performance.now()
  render()
  saveGame()
  const event = soundOf(before)
  if (soundOn && event) playSound(event)
  if (isCleared(game.level, game.state)) finish()
  return true
}

/** 動いた結果に合う音を1つ選ぶ。 */
function soundOf(before: Game): SoundEvent | null {
  const { level, state } = game
  if (isCleared(level, state)) return 'cleared'
  const pushed = state.boxes.find((box, i) => box !== before.state.boxes[i])
  if (pushed === undefined) return null
  return level.goals.includes(pushed) ? 'goal' : 'push'
}

function finish() {
  stopRepeating()
  const { fewest } = LEVELS[current]
  const count = game.moves.length
  const best = loadBest(current)
  recordPlay(recordBook(current), count)
  const improved = best === 0 || count < best
  if (improved) {
    bests[current] = count
    save(bestKey(current), String(count))
  }
  const allCleared = LEVELS.every((_, i) => loadBest(i) > 0)
  // 最後に残っていた面をクリアしたときだけ、全部のクリアを知らせる
  if (allCleared && best === 0) showSign(panelTitle, icon('trophy'), `全${LEVELS.length}面クリア！`)
  else showSign(panelTitle, icon('check'), 'クリア！')
  showSign(panelResult, `${icon('steps')}${count} / ${icon('star')}${fewest}`, `${count}手（最短は${fewest}手）`)
  if (count === fewest) showSign(panelBest, icon('star'), '最短の手数でクリア！')
  else showSign(panelBest, icon('crown'), improved && best > 0 ? '自己ベスト更新！' : '')
  const isLast = current + 1 === LEVELS.length
  showButton(nextButton, icon(isLast ? 'grid' : 'play'), isLast ? '面を選ぶ' : '次の面へ')
  panelTimer = window.setTimeout(() => {
    panel.hidden = false
    nextButton.focus({ preventScroll: true })
  }, PANEL_MS)
}

function open(index: number) {
  current = index
  save(LEVEL_KEY, String(LEVELS[index].id))
  start(resume(parseLevel(LEVELS[index].rows), load(movesKey(index))))
}

function start(next: Game) {
  stopRepeating()
  clearTimeout(panelTimer)
  panel.hidden = true
  chooser.hidden = true
  game = next
  discarded = null
  showSign(levelText, `${icon('flag')}${current + 1}`, `${current + 1}面`)
  showSign(fewestText, `${icon('star')}${LEVELS[current].fewest}`, `最短 ${LEVELS[current].fewest}手`)
  build()
  render()
}

function restart() {
  const before = game
  start(createGame(game.level))
  if (before.moves.length > 0 && !isCleared(before.level, before.state)) discarded = before
  render()
  saveGame()
}

function undoMove() {
  if (!chooser.hidden || isCleared(game.level, game.state)) return stopRepeating()
  const previous = undo(game) ?? discarded
  if (!previous) return stopRepeating()
  // やり直す前に戻したら、押し続けていても、そこで止める
  if (previous === discarded) stopRepeating()
  discarded = null
  game = previous
  render()
  saveGame()
}

function next() {
  if (current + 1 < LEVELS.length) open(current + 1)
  else showChooser()
}

function showChooser() {
  stopRepeating()
  levelButtons.replaceChildren(
    ...LEVELS.map(({ fewest }, i) => {
      const best = loadBest(i)
      const button = document.createElement('button')
      button.type = 'button'
      const mark = document.createElement('span')
      if (best > 0) mark.innerHTML = icon(best === fewest ? 'star' : 'check')
      button.append(String(i + 1), mark)
      const record = best === 0 ? '' : best === fewest ? '、最短の手数でクリア済み' : `、${best}手でクリア済み`
      button.setAttribute('aria-label', `${i + 1}面${record}`)
      if (i === current) button.setAttribute('aria-current', 'true')
      onPress(button, () => open(i))
      return button
    }),
  )
  chooser.hidden = false
  levelButtons.querySelector<HTMLElement>('[aria-current]')!.focus({ preventScroll: true })
}

function closeChooser() {
  chooser.hidden = true
}

/** 押されたマスへ歩く。隣の荷物なら押す。 */
function pressCell(cell: number) {
  stopRepeating()
  const { level, state } = game
  if (state.boxes.includes(cell)) {
    const direction = DIRECTIONS.find((direction) => state.player + offset(level, direction) === cell)
    if (direction) move(direction)
    return
  }
  const path = walkTo(level, state, cell)
  if (!path || path.length === 0) return
  const walk = () => {
    if (!move(path.shift()!) || path.length === 0) stopRepeating()
  }
  walk()
  if (path.length > 0) repeat(walk, STEP_MS)
}

function cellAt(x: number, y: number): number | null {
  const box = boardElement.getBoundingClientRect()
  const { width, height } = game.level
  const column = Math.floor(((x - box.left) / box.width) * width)
  const row = Math.floor(((y - box.top) / box.height) * height)
  return column >= 0 && column < width && row >= 0 && row < height ? row * width + column : null
}

/** 触れている指か、押しているマウス。direction は、スワイプで動いた向き。 */
type Hold = { pointerId: number; x: number; y: number; touch: boolean; direction: Direction | null }
let hold: Hold | null = null

function release() {
  if (hold?.direction) stopRepeating()
  hold = null
}

/** 指で押した操作を、離したときに受け取り済みか。 */
let tapped = false

// 荷物が指で隠れないように、盤面の外でもスワイプを受け付ける
window.addEventListener('pointerdown', (event) => {
  tapped = false
  release()
  // 2本目の指が触れたら拡大の操作なので、動かさない
  if (!event.isPrimary || event.button !== 0) return
  if ((event.target as Element).closest('button, a, [role="dialog"]')) return
  const { pointerId, clientX: x, clientY: y } = event
  hold = { pointerId, x, y, touch: event.pointerType !== 'mouse', direction: null }
})

window.addEventListener('pointermove', (event) => {
  if (!hold?.touch || event.pointerId !== hold.pointerId) return
  const direction = swipeDirection(event.clientX - hold.x, event.clientY - hold.y)
  if (!direction) return
  hold.x = event.clientX
  hold.y = event.clientY
  // 指を離さずに同じ向きへ動かし続けても、1回のスワイプとみなす
  if (direction === hold.direction) return
  hold.direction = direction
  move(direction)
  if (!isCleared(game.level, game.state)) repeat(() => move(direction), HOLD_MS)
})

window.addEventListener('pointerup', (event) => {
  if (!hold || event.pointerId !== hold.pointerId) return
  const { direction } = hold
  release()
  if (direction) return
  const cell = cellAt(event.clientX, event.clientY)
  if (cell !== null) pressCell(cell)
})
window.addEventListener('pointercancel', release)

/** スワイプの直後のタップでは click が届かないことがあるので、指で押したボタンは離したときに受け取る。 */
function onPress(button: HTMLButtonElement, action: () => void) {
  button.addEventListener('pointerup', (event) => {
    if (event.pointerType === 'mouse' || button.disabled) return
    // 押したまま外へ出てから離したら、やめたとみなす
    if (!button.contains(document.elementFromPoint(event.clientX, event.clientY))) return
    tapped = true
    action()
  })
  button.addEventListener('click', (event) => {
    if (event.detail === 0 || !tapped) action()
  })
}
onPress(soundButton, toggleSound)
onPress(restartButton, restart)
onPress(againButton, restart)
onPress(nextButton, next)
onPress(chooseButton, showChooser)
onPress(closeButton, closeChooser)

// 押し続けると続けて戻せるように、触れたときに戻し始める
undoButton.addEventListener('pointerdown', (event) => {
  if (!event.isPrimary || event.button !== 0) return
  repeat(undoMove, HOLD_MS)
  undoMove()
})
for (const type of ['pointerup', 'pointercancel', 'pointerleave']) undoButton.addEventListener(type, stopRepeating)
// ここでは、キーボードと読み上げの操作だけを受け取る
undoButton.addEventListener('click', (event) => event.detail === 0 && undoMove())

setUpHelp()
// 面が多いので、今の面の記録だけを見せる
setUpRecords(
  () => [{ book: recordBook(current), picture: `${icon('flag')}${current + 1}`, name: `${current + 1}面` }],
  { speak: (moves) => `${moves}手` },
)
for (const piece of document.querySelectorAll<HTMLElement>('[data-piece]')) piece.innerHTML = piece.dataset.piece === 'box' ? BOX : PLAYER

window.addEventListener('keydown', (event) => {
  // Alt+← の「戻る」など、ブラウザの操作は妨げない
  if (event.altKey || event.ctrlKey || event.metaKey) return
  if (event.key === 'Escape') return closeChooser()
  const direction = ARROWS[event.key]
  if (!direction && event.key.toLowerCase() !== 'z') return
  // ページが動かないようにする
  event.preventDefault()
  if (event.repeat && performance.now() - movedAt < STEP_MS) return
  stopRepeating()
  if (direction) move(direction)
  else {
    movedAt = performance.now()
    undoMove()
  }
})

document.addEventListener('visibilitychange', () => {
  release()
  stopRepeating()
})

const lastId = Number(load(LEVEL_KEY))
open(Math.max(0, LEVELS.findIndex(({ id }) => id === lastId)))
