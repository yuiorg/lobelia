import { parseBest } from '../../src/best.ts'
import { loadRanked, recordPlay, scoreOf, toEntry, undosOf } from '../../src/records.ts'
import type { Entry, RecordBook } from '../../src/records.ts'
import { setUpRecords, undosPicture } from '../../src/recordsView.ts'
import { hideConfetti, showConfetti } from '../../src/confetti.ts'
import { COUNT_MS, ENDING_NOTES, countedScore, rankingRows } from '../../src/ending.ts'
import { playNotes, unlockSound } from '../../src/sound.ts'
import { load, save } from '../../src/storage.ts'
import { swipeDirection } from '../../src/swipe.ts'
import type { Direction } from '../../src/swipe.ts'
import { GOALS, hasReachedGoal, isStuck, slide } from './board.ts'
import type { Size, Tile } from './board.ts'
import { createGame, play, undo } from './game.ts'
import type { Game } from './game.ts'
import { LOOK_MS, rankText } from './ending.ts'
import { formatGame, parseGame } from './saved.ts'
import { playSound } from './sound.ts'
import type { SoundEvent } from './sound.ts'
import { setUpHelp } from '../../src/help.ts'
import { icon } from '../../src/icons.ts'
import { showResultRows } from '../../src/result.ts'
import { fillIcons, showSign, showSound } from '../../src/signs.ts'

fillIcons()

const KEYS: Partial<Record<string, Direction>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
}

const boardElement = document.querySelector<HTMLElement>('#board')!
const restartButton = document.querySelector<HTMLButtonElement>('#restart')!
const undoButton = document.querySelector<HTMLButtonElement>('#undo')!
const sizeChoice = document.querySelector<HTMLElement>('#size')!
const goalText = document.querySelector<HTMLElement>('#goal')!
const scoreText = document.querySelector<HTMLElement>('#score')!
const undosText = document.querySelector<HTMLElement>('#undos')!
const bestText = document.querySelector<HTMLElement>('#best')!
const soundButton = document.querySelector<HTMLButtonElement>('#sound')!
const stage = document.querySelector<HTMLElement>('.stage')!
const finalResult = document.querySelector<HTMLElement>('#final')!
const finalTile = document.querySelector<HTMLElement>('#final-tile')!
const finalScore = document.querySelector<HTMLElement>('#final-score')!
const finalUndos = document.querySelector<HTMLElement>('#final-undos')!
const finalRank = document.querySelector<HTMLElement>('#final-rank')!
const ranking = document.querySelector<HTMLElement>('#ranking')!
const panel = document.querySelector<HTMLElement>('#panel')!
const panelTitle = document.querySelector<HTMLElement>('#panel-title')!
const panelBest = document.querySelector<HTMLElement>('#panel-best')!
const continueButton = document.querySelector<HTMLButtonElement>('#continue')!
const panelUndoButton = document.querySelector<HTMLButtonElement>('#panel-undo')!
const againButton = document.querySelector<HTMLButtonElement>('#again')!

/** 動きがすべて終わるまでの時間（ミリ秒）。style.css の --slide と --pop の合計より長くする。 */
const MOTION_MS = 300

function createSquare(className: string, x: number, y: number): HTMLElement {
  const element = document.createElement('div')
  element.className = className
  place(element, x, y)
  return element
}

function place(element: HTMLElement, x: number, y: number) {
  element.style.setProperty('--x', String(x))
  element.style.setProperty('--y', String(y))
}

const SOUND_KEY = 'number-puzzle-sound'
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

let game: Game
/** reached: 目指す数字を作って、続けるかを選んでいる、over: 動かせなくなって終わった、asking: やり直してよいか聞いている */
let state: 'playing' | 'reached' | 'over' | 'asking' = 'playing'
/**
 * 達成したときと終わったときの演出が、どこまで進んだか。
 * look: 盤面だけを見せる、count: 結果の画面で得点を数え上げる、done: 結果を全部見せて、次の操作を待つ
 */
let ending: 'look' | 'count' | 'done' = 'done'
let endingTimer = 0
/** 今のゲームを始めたときの最高得点。 */
let before = 0
/** 数字の番号ごとの、画面の部品。同じ部品を動かし続けると、場所の変化が滑る動きになる。 */
const elements = new Map<number, HTMLElement>()
/** 合わさって消える途中の部品。 */
let leaving: HTMLElement[] = []
let motionTimer = 0

/** まだ画面にない数字を出す。merged は合わさってできた数字、added は新しく出た数字、still は戻ってきた数字。 */
function show({ id, value, x, y }: Tile, motion: 'merged' | 'added' | 'still') {
  const element = createSquare(`tile ${motion}`, x, y)
  element.textContent = String(value)
  element.dataset.value = String(value)
  element.dataset.digits = String(String(value).length)
  elements.set(id, element)
  boardElement.append(element)
}

/** 前の動きを終わらせる。途中で次の操作が来ても、消えるはずの数字を残さない。 */
function settle() {
  clearTimeout(motionTimer)
  for (const element of leaving) element.remove()
  leaving = []
  for (const element of elements.values()) {
    element.classList.remove('merged', 'added')
    // 滑っている途中から次へ動くと斜めに進んでしまうので、先に着かせる
    for (const animation of element.getAnimations()) animation.finish()
  }
}

/** 読み上げでは、盤面を1つの図として、上の行から順に数字を伝える。 */
function describeBoard() {
  const { size, tiles } = game.board
  const rows = Array.from({ length: size }, (_, y) => {
    const values = Array.from({ length: size }, (_, x) => tiles.find((tile) => tile.x === x && tile.y === y)?.value)
    return `${y + 1}行目 ${values.map((value) => value ?? '空き').join(' ')}`
  })
  boardElement.setAttribute('aria-label', `盤面。${rows.join('、')}`)
}

/** 盤面に合わせて、遊べるか、達成したか、終わったかを決める。 */
function updateState() {
  // 達成の知らせは1回だけ出す
  if (!game.continued && hasReachedGoal(game.board)) state = 'reached'
  else state = isStuck(game.board) ? 'over' : 'playing'
  return state
}

const bestKey = (size: Size) => `number-puzzle-best-${size}`
/** 大きさごとの最高得点。保存が禁止されているブラウザでも、開いている間は残す。 */
const bests: Record<Size, number> = { 3: 0, 4: 0, 5: 0 }

/** 得点を画面に出し、最高得点を超えていたら更新する。 */
function showScore() {
  const { score, undos } = game
  const { size } = game.board
  // 別のタブで出した、より高い得点は消さない
  bests[size] = Math.max(bests[size], parseBest(load(bestKey(size))))
  if (score > bests[size]) {
    bests[size] = score
    // 途中で閉じても残るように、更新するたびに保存する
    save(bestKey(size), String(score))
  }
  showSign(scoreText, `${icon('star')}${score}`, `得点 ${score}`)
  showSign(undosText, undosPicture(undos), `戻した回数 ${undos}`)
  showSign(bestText, `${icon('crown')}${bests[size]}`, `最高 ${bests[size]}`)
}

const SIZES: readonly Size[] = [3, 4, 5]

/** 戻せるようになる前に終わったゲームは、終わったときに記録してある。 */
const isRecorded = ({ board, history }: Game) => history.length === 0 && isStuck(board)

/**
 * 今の最高得点が、その大きさで続いているゲームで出したものなら、始めたときの最高得点を渡す。
 * 動かせなくなっても、戻して続けられるので、やり直すまでは pending にする。
 */
function recordBook(size: Size): RecordBook {
  const best = Math.max(bests[size], parseBest(load(bestKey(size))))
  const current = size === game.board.size ? game : parseGame(load(gameKey(size)), size)
  const start = current === game ? before : current?.before
  const isOwn = current !== null && start !== undefined && best <= current.score
  const isPending = current !== null && isStuck(current.board) && !isRecorded(current)
  return {
    key: `number-puzzle-records-${size}`,
    oldBest: isOwn ? start : best,
    pending: isPending ? toEntry(current.score, current.undos) : null,
  }
}

/** 1回のゲームの終わりに記録する。終わったあとか途中で、やり直したとき。 */
function recordGame() {
  recordPlay(recordBook(game.board.size), game.score, { undos: game.undos })
}

/** 増えた得点を、得点の横に浮かべて見せる。続けて増えたときは、新しいほうだけを見せる。 */
function showGain(gained: number) {
  document.querySelector('.gain')?.remove()
  if (gained === 0) return
  const element = document.createElement('span')
  element.className = 'gain'
  element.textContent = `+${gained}`
  // 得点は隣に出ているので、読み上げでは省く
  element.setAttribute('aria-hidden', 'true')
  element.addEventListener('animationend', () => element.remove())
  undosText.after(element)
}

const biggestOf = ({ board }: Game) => board.tiles.reduce((a, b) => (b.value > a.value ? b : a))
const prefersStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const isEnding = () => (state === 'over' || state === 'reached') && ending !== 'done'

/** 今のゲームの順位。戻せるようになる前に終わったゲームは、もう記録にあるので、そこから探す。 */
function rankGame() {
  const ranked = loadRanked(recordBook(game.board.size))
  if (!isRecorded(game)) return ranked
  const isThis = (entry: Entry) => scoreOf(entry) === game.score && undosOf(entry) === game.undos
  return { ...ranked, rank: ranked.records.best.findIndex(isThis) }
}

/** 終わったときの結果。得点、順位、3位までの最高得点を並べる。 */
function showFinal() {
  const { score, undos, board } = game
  const { records, rank } = rankGame()
  const { value } = biggestOf(game)
  finalTile.textContent = String(value)
  finalTile.dataset.value = String(value)
  finalTile.dataset.digits = String(String(value).length)
  showSign(finalScore, String(ending === 'count' ? 0 : score), String(score))
  finalUndos.textContent = `戻した回数 ${undos}回`
  finalRank.textContent = rankText(records, rank, toEntry(score, undos))
  // 新記録のほかは、表を見ればわかるので、読み上げだけにする
  finalRank.classList.toggle('spoken', rank !== 0)
  ranking.setAttribute('aria-label', `${board.size}×${board.size}の最高得点`)
  ranking.innerHTML = rankingRows(records, rank, { speak: (score) => `${score}点`, undos: true })
}

/** 盤面を少し見せてから、結果の画面を出す。途中で押したら、finishEnding で最後まで飛ばす。 */
function startEnding() {
  ending = 'look'
  stage.dataset.ending = state
  elements.get(biggestOf(game).id)!.classList.add('biggest')
  if (state === 'reached' && !prefersStill()) showConfetti(stage)
  endingTimer = window.setTimeout(state === 'over' && !prefersStill() ? countScore : finishEnding, LOOK_MS)
}

function countScore() {
  ending = 'count'
  updatePanel()
  const startedAt = performance.now()
  const tick = () => {
    const elapsed = performance.now() - startedAt
    showSign(finalScore, String(countedScore(game.score, elapsed)), String(game.score))
    if (elapsed >= COUNT_MS) finishEnding()
    else endingTimer = window.setTimeout(tick, 30)
  }
  tick()
}

function finishEnding() {
  clearTimeout(endingTimer)
  // 最後の動きの途中で押したときは、動きも終わらせる
  settle()
  ending = 'done'
  stage.dataset.ending = state
  updatePanel()
  if (state !== 'over') return
  const { rank } = rankGame()
  if (rank < 0) return
  if (rank === 0 && !prefersStill()) showConfetti(stage)
  if (soundOn) playNotes(rank === 0 ? ENDING_NOTES.record : ENDING_NOTES.ranked, true)
}

/** 戻したり、別のゲームを始めたりするときに、演出を片付ける。 */
function clearEnding() {
  clearTimeout(endingTimer)
  ending = 'done'
  delete stage.dataset.ending
  hideConfetti(stage)
  boardElement.querySelector('.biggest')?.classList.remove('biggest')
}

function updatePanel() {
  panel.hidden = state === 'playing' || (isEnding() && ending === 'look')
  if (state === 'playing' || panel.hidden) return
  const { score, undos, board } = game
  panel.dataset.state = state
  panel.dataset.ending = ending
  finalResult.hidden = state !== 'over'
  if (state === 'over') showFinal()
  const goal = GOALS[board.size]
  panelTitle.textContent = { reached: `${goal}を達成！`, over: 'もう動かせません', asking: 'リトライ？' }[state]
  // 終わったことは見ればわかるので、読み上げだけにする
  panelTitle.classList.toggle('spoken', state === 'over')
  // 聞いているときは、文のすぐ下にボタンを置く。今の得点は、盤面の上にも出ている
  showResultRows(state !== 'reached' ? [] : [['得点', String(score)], ['戻した回数', `${undos}回`]])
  panelBest.hidden = state !== 'reached' || score === 0 || score < bests[board.size]
  continueButton.hidden = state === 'over'
  panelUndoButton.hidden = state !== 'over' || game.history.length === 0
  againButton.textContent = state === 'over' ? 'もう一度' : 'はじめから'
  if (isEnding()) return
  // キーボードだけでも、すぐ選べるようにする
  // 矢印キーで大きさを選んでいる途中なら、続けて選べるように焦点を動かさない
  if (document.activeElement instanceof HTMLInputElement) return
  const button = state === 'over' ? againButton : continueButton
  button.focus({ preventScroll: true })
}

const SIZE_KEY = 'number-puzzle-size'

/** 大きさを変えても前の盤面が消えないように、大きさごとに分ける。4×4は、大きさを選べるようになる前からの名前を使う。 */
const gameKey = (size: Size) => (size === 4 ? 'number-puzzle-game' : `number-puzzle-game-${size}`)

/** いつ閉じても続きから遊べるように、盤面が変わるたびに保存する。 */
function saveGame() {
  save(gameKey(game.board.size), formatGame({ ...game, before }))
}

/** 新しいゲームか、保存してあったゲームを始める。 */
function start(next: Game) {
  settle()
  clearEnding()
  elements.clear()
  game = next
  const { board, score } = game
  const best = Math.max(bests[board.size], parseBest(load(bestKey(board.size))))
  // 始めたときの値がなければ、今の最高得点が、このゲームで出したものでないときだけ使う
  before = game.before ?? (best > score || isStuck(board) ? best : 0)
  updateState()
  showScore()
  showGain(0)
  updatePanel()
  updateUndo()
  const { size, tiles } = board
  goalText.textContent = String(GOALS[size])
  boardElement.style.setProperty('--size', String(size))
  boardElement.replaceChildren(
    ...Array.from({ length: size * size }, (_, i) => createSquare('cell', i % size, Math.floor(i / size))),
  )
  for (const tile of tiles) show(tile, 'added')
  describeBoard()
}

function startNew(size: Size) {
  const before = Math.max(bests[size], parseBest(load(bestKey(size))))
  start({ ...createGame(size, Math.random), before })
  saveGame()
}

function restart() {
  if (game.score > 0 && !isRecorded(game)) recordGame()
  startNew(game.board.size)
}

/** 長く遊んだ盤面を押しまちがいで消さないように、途中なら聞いてからやり直す。 */
function askRestart() {
  // 結果を見る前に、次のゲームを始めない
  if (isEnding()) {
    finishEnding()
    return
  }
  if (state !== 'playing' || game.score === 0) {
    restart()
    return
  }
  state = 'asking'
  updatePanel()
}

/** その大きさの続きがあれば続きから、なければ新しく始める。 */
function open(size: Size) {
  const saved = parseGame(load(gameKey(size)), size)
  if (saved) start(saved)
  else startNew(size)
}

function chooseSize(input: HTMLInputElement) {
  input.checked = true
  const size = Number(input.value) as Size
  if (size === game.board.size) return
  save(SIZE_KEY, input.value)
  open(size)
}

/** 動かした結果に合う音を1つ選ぶ。 */
function soundOf(absorbed: readonly Tile[]): SoundEvent {
  if (state === 'reached' || state === 'over') return { type: state }
  if (absorbed.length === 0) return { type: 'move' }
  return { type: 'merge', value: Math.max(...absorbed.map((tile) => tile.value)) * 2 }
}

function move(direction: Direction) {
  if (state !== 'playing') return
  const played = play(game, direction)
  // 何も動かなかったら、新しい数字も出さない
  if (!played) return
  settle()
  game = played.game
  const { result } = played
  showScore()
  showGain(result.gained)
  updateState()
  ending = 'look'
  updateUndo()
  saveGame()
  if (soundOn) playSound(soundOf(result.absorbed))

  for (const { id, x, y } of result.absorbed) {
    const element = elements.get(id)!
    place(element, x, y)
    elements.delete(id)
    leaving.push(element)
  }
  for (const tile of game.board.tiles) {
    const element = elements.get(tile.id)
    if (element) place(element, tile.x, tile.y)
    else show(tile, result.board.tiles.includes(tile) ? 'merged' : 'added')
  }
  describeBoard()
  motionTimer = window.setTimeout(() => {
    settle()
    // 最後の動きを見せてから知らせる
    if (isEnding()) startEnding()
  }, MOTION_MS)
}

function updateUndo() {
  undoButton.disabled = game.history.length === 0
}

/** 1手戻す。終わったあとや、達成したときの画面からも戻せる。 */
function undoMove() {
  const previous = undo(game)
  if (!previous) return
  settle()
  clearEnding()
  const { score } = game
  const { direction } = game.history.at(-1)!
  const { size } = game.board
  game = previous
  // このゲームで出した最高得点も一緒に戻す。ほかで出した、より高い得点には触らない
  if (score > before && Math.max(bests[size], parseBest(load(bestKey(size)))) === score) {
    bests[size] = Math.max(before, game.score)
    save(bestKey(size), String(bests[size]))
  }
  showScore()
  showGain(0)
  updateState()
  updatePanel()
  updateUndo()
  saveGame()
  if (soundOn) playSound({ type: 'move' })

  const { tiles } = game.board
  for (const [id, element] of elements) {
    if (tiles.some((tile) => tile.id === id)) continue
    element.remove()
    elements.delete(id)
  }
  // 合わさった2つは、合わさった場所から元の場所へ分かれる
  for (const tile of slide(game.board, direction)!.absorbed) show(tile, 'still')
  boardElement.getBoundingClientRect()
  for (const { id, x, y } of tiles) place(elements.get(id)!, x, y)
  describeBoard()
}

function continueGame() {
  if (state === 'reached') game = { ...game, continued: true }
  saveGame()
  // 目指す数字を作った操作で、同時に動かせなくなっていることもある
  updateState()
  clearEnding()
  updatePanel()
}

const actions = new Map<EventTarget, () => void>([
  [undoButton, undoMove],
  [panelUndoButton, undoMove],
  [restartButton, askRestart],
  [againButton, restart],
  [continueButton, continueGame],
  [soundButton, toggleSound],
])
/** 指で押した操作を、離したときに受け取り済みか。 */
let tapped = false

for (const [button, action] of actions) {
  button.addEventListener('click', (event) => {
    const byKeyboard = (event as MouseEvent).detail === 0
    if (byKeyboard || !tapped) action()
    // 指やマウスで押したあとに焦点が残ると、スペースキーでうっかりやり直してしまう
    if (!byKeyboard) (button as HTMLElement).blur()
  })
}

for (const label of sizeChoice.querySelectorAll('label')) actions.set(label, () => chooseSize(label.querySelector('input')!))
sizeChoice.addEventListener('change', (event) => chooseSize(event.target as HTMLInputElement))
sizeChoice.addEventListener('click', (event) => {
  // 指やマウスで選んだあとに焦点が残ると、次の矢印キーで大きさが変わってしまう
  if (event.detail > 0) (document.activeElement as HTMLElement | null)?.blur()
})

setUpHelp()
setUpRecords(
  () => SIZES.map((size) => ({ book: recordBook(size), picture: `${size}×${size}`, name: `${size}×${size}` })),
  { speak: (score) => `${score}点`, undos: true },
)

window.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' || event.key === ' ') {
    const onPage = event.target === document.body
    // 演出の途中では、結果まで飛ばすだけにする。押したままで、次のゲームまで進まないようにもする
    if (isEnding() && onPage) finishEnding()
    else if (!event.repeat || event.target !== againButton) return
    event.preventDefault()
    return
  }
  if (event.key.toLowerCase() === 'z' && !event.altKey && !event.shiftKey) {
    event.preventDefault()
    undoMove()
    return
  }
  // Alt+← の「戻る」など、ブラウザの操作は妨げない
  if (event.altKey || event.ctrlKey || event.metaKey) return
  // キーボードで大きさを選んでいる間は、矢印キーを選ぶ操作に使う
  if (event.target instanceof HTMLInputElement) return
  const direction = KEYS[event.key]
  if (!direction) return
  // ページが動かないようにする
  event.preventDefault()
  // 押したままにしても、1回だけ動かす
  if (!event.repeat) move(direction)
})

/** スワイプの始点。指が触れていない間と、1回動かしたあとは null。 */
let swipeStart: { x: number; y: number } | null = null

// 数字が指で隠れないように、盤面の外でもスワイプを受け付ける
window.addEventListener('pointerdown', (event) => {
  tapped = false
  if (event.pointerType === 'mouse') return
  // 2本目の指が触れたら拡大の操作なので、動かさない
  swipeStart = event.isPrimary ? { x: event.clientX, y: event.clientY } : null
})
window.addEventListener('pointermove', (event) => {
  if (!swipeStart || !event.isPrimary) return
  const direction = swipeDirection(event.clientX - swipeStart.x, event.clientY - swipeStart.y)
  if (!direction) return
  // 1回のスワイプで動かすのは1回だけ
  swipeStart = null
  move(direction)
})
window.addEventListener('pointerup', (event) => {
  // スワイプの直後のタップでは click が届かないことがあるので、指で押した部品は離したときに受け取る
  const action = swipeStart && event.target && actions.get(event.target)
  const isTap = swipeStart !== null || event.pointerType === 'mouse'
  swipeStart = null
  // 演出の途中で盤面や余白を押したら、結果まで飛ばす。続けてスワイプしていただけなら、飛ばさない
  if (isTap && isEnding() && !(event.target as Element).closest('button, a, label, dialog')) {
    tapped = true
    finishEnding()
    return
  }
  if (!action) return
  tapped = true
  action()
})
window.addEventListener('pointercancel', () => (swipeStart = null))

const inputs = [...sizeChoice.querySelectorAll('input')]
const lastSize = load(SIZE_KEY)
const firstInput = inputs.find((input) => input.value === lastSize) ?? inputs.find((input) => input.defaultChecked)!
firstInput.checked = true
open(Number(firstInput.value) as Size)
