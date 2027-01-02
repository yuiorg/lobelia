import { setUpHelp } from '../../src/help.ts'
import { icon } from '../../src/icons.ts'
import { setUpEnding } from '../../src/ending.ts'
import { loadRecords, rankOfLast, recordPlay } from '../../src/records.ts'
import { setUpRecords } from '../../src/recordsView.ts'
import { fillIcons, showSign, showSound } from '../../src/signs.ts'
import acorn from '../../src/site/acorn.svg'
import button from '../../src/site/button.svg'
import marble from '../../src/site/marble.svg'
import { unlockSound } from '../../src/sound.ts'
import { load, save } from '../../src/storage.ts'
import { COLUMNS, GOAL, ROWS, YOU, chooseSteps, createGame, formatGame, landingOf, move, optionsOf, parseGame, roll, scoreOf, winnerOf } from './game.ts'
import type { Game, Square } from './game.ts'
import { playSound } from './sound.ts'
import type { Sound } from './sound.ts'

fillIcons()

const element = <T extends HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!
const playersElement = element('players')
const board = element('board')
const notice = element('notice')
const messageText = element('message')
const diceElement = element('dice')
const soundButton = element<HTMLButtonElement>('sound')
const fastButton = element<HTMLButtonElement>('fast')

/** 進み方の速さ（ミリ秒）。1マス進む時間は、style.css の駒の動きより長くする。 */
const ROLL_MS = 600
const HOP_MS = 190
/** 相手がサイコロを振るまでと、振ってから進む目を選ぶまで。 */
const THINK_MS = 450
const CHOOSE_MS = 800
/** 止まったマスの知らせを読む時間と、そのあと駒が動く時間。 */
const NOTICE_MS = 1100
const SLIDE_MS = 500
/** 早送りの速さ。何が起きたかは、ちらっと見える。 */
const FAST = 5
/** ゴールした駒が跳ねるのを見せてから、結果を出すまでの時間。 */
const LOOK_MS = 1800

/** 駒は、引き出しに転がっている物。 */
const TOYS = [
  { name: 'あなた', picture: marble },
  { name: 'どんぐり', picture: acorn },
  { name: 'ボタン', picture: button },
]
const toy = (player: number) => `<img src="${TOYS[player].picture}" alt="" />`

type Look = { picture: string; /** 知らせに出す短い言葉。 */ text: string; sound?: Sound }
const LOOKS: Record<Square, Look> = {
  plain: { picture: '', text: '' },
  '+2': { picture: '+2', text: '2マス進む', sound: 'good' },
  '+3': { picture: '+3', text: '3マス進む', sound: 'good' },
  '-2': { picture: '−2', text: '2マス戻る', sound: 'bad' },
  '-3': { picture: '−3', text: '3マス戻る', sound: 'bad' },
  rest: { picture: icon('rest'), text: '1回休み', sound: 'bad' },
  again: { picture: icon('dice'), text: 'もう1回振る', sound: 'good' },
  swap: { picture: icon('swap'), text: '先頭と入れ替わる', sound: 'swap' },
  pit: { picture: icon('pit'), text: '落とし穴！', sound: 'pit' },
}

// ---- 音 ----

const SOUND_KEY = 'sugoroku-sound'
let soundOn = load(SOUND_KEY) !== 'off'
showSound(soundButton, soundOn)
soundButton.addEventListener('click', () => {
  soundOn = !soundOn
  showSound(soundButton, soundOn)
  if (soundOn) unlockSound()
  save(SOUND_KEY, soundOn ? 'on' : 'off')
})

// 指では、触れたときではなく離したときに、音を鳴らしてよい操作とみなされる
for (const type of ['keydown', 'pointerdown', 'pointerup']) {
  // 音がオフの間は、スマホで流している音楽などを止めないように、何もしない
  window.addEventListener(type, () => soundOn && unlockSound(), true)
}

const sound = (name: Sound) => soundOn && playSound(name)

const ending = setUpEnding(element('panel'), { sound: () => soundOn })

// ---- 時間 ----

/** 次にすること。いつも1つだけで、遊び方や記録を開いている間は待つ。 */
let waiting: { ms: number; run: () => void } | null = null
let timer = 0
let paused = false
/** 今、早送りで動かしているか。 */
let fast = false

function later(ms: number, run: () => void) {
  waiting = { ms, run }
  if (!paused) startTimer()
}

function startTimer() {
  if (!waiting) return
  timer = window.setTimeout(() => {
    const { run } = waiting!
    waiting = null
    run()
  }, waiting.ms / (fast ? FAST : 1))
}

/** 一度押したら、次からの相手の番も早送りのままにする。もう一度押すと、もとの速さに戻る。 */
const FAST_KEY = 'sugoroku-fast'
let fastOn = load(FAST_KEY) === 'on'

/** 早送りするのは相手の番だけで、自分の駒はいつもの速さで動かす。 */
function showFast(theirs: boolean) {
  fast = fastOn && theirs
  board.classList.toggle('fast', fast)
  fastButton.hidden = !theirs
  fastButton.setAttribute('aria-pressed', String(fastOn))
}

fastButton.addEventListener('click', () => {
  fastOn = !fastOn
  save(FAST_KEY, fastOn ? 'on' : 'off')
  showFast(true)
  if (paused) return
  // 今待っている分の速さも変える
  clearTimeout(timer)
  startTimer()
})

const dialogEvents = {
  onOpen() {
    paused = true
    clearTimeout(timer)
  },
  onClose() {
    paused = false
    startTimer()
  },
}

// ---- 盤面 ----

/** 道は左下から始まり、段ごとに向きを変えながら上る。 */
const placeOf = (index: number) => {
  const y = Math.floor(index / COLUMNS)
  const along = index % COLUMNS
  return { x: y % 2 === 0 ? along : COLUMNS - 1 - along, y }
}

function setPlace(target: HTMLElement, index: number) {
  const { x, y } = placeOf(index)
  target.style.setProperty('--x', String(x))
  target.style.setProperty('--y', String(y))
}

const ROAD = Array.from({ length: GOAL + 1 }, (_, index) => placeOf(index))
/** マスをつなぐ道。横向きのスマホでは、盤面を横に寝かせる。 */
const road = (name: string, width: number, height: number, points: { x: number; y: number }[]) =>
  `<svg class="${name}" viewBox="0 0 ${width} ${height}" aria-hidden="true"><path d="M${points.map(({ x, y }) => `${x + 0.5} ${y + 0.5}`).join('L')}" /></svg>`
board.innerHTML =
  road('tall', COLUMNS, ROWS, ROAD.map(({ x, y }) => ({ x, y: ROWS - 1 - y }))) +
  road('wide', ROWS, COLUMNS, ROAD.map(({ x, y }) => ({ x: y, y: COLUMNS - 1 - x })))

const squares = ROAD.map((_, index) => {
  const square = document.createElement('div')
  square.className = 'square'
  setPlace(square, index)
  // 光っているマスを押しても選べる。キーボードと読み上げでは、サイコロのボタンで選ぶ
  square.addEventListener('click', () => {
    const steps = choosing() ? optionsOf(game).find((steps) => landingOf(game, steps) === index) : undefined
    if (steps) go(steps)
  })
  return square
})
const pieces = TOYS.map((_, player) => {
  const piece = document.createElement('div')
  piece.className = 'piece'
  piece.innerHTML = toy(player)
  return piece
})
board.append(...squares, ...pieces)

function drawBoard() {
  squares.forEach((square, index) => {
    const kind = game.board[index]
    square.dataset.square = index === 0 ? 'start' : index === GOAL ? 'goal' : kind
    square.innerHTML = index === 0 ? '<small>スタート</small>' : index === GOAL ? `${icon('trophy')}<small>ゴール</small>` : LOOKS[kind].picture
  })
}

/** 画面に出ている駒の場所。動いている間は、game より遅れて追いつく。 */
let shown: number[] = []

function showPieces() {
  pieces.forEach((piece, player) => {
    setPlace(piece, shown[player])
    const together = shown.filter((position) => position === shown[player]).length
    piece.dataset.corner = together > 1 ? String(player) : ''
    piece.classList.toggle('turn', player === acting)
  })
  playersElement.innerHTML = TOYS.map(({ name }, player) => {
    const left = GOAL - shown[player]
    const rest = resting[player] ? icon('rest') : ''
    return `<p class="${player === acting ? 'turn' : ''}"><span class="toy" aria-hidden="true">${toy(player)}</span>
      <span class="about" aria-hidden="true"><span>${player === YOU ? name : icon('robot')}</span><span>${rest || `あと<b>${left}</b>`}</span></span>
      <span class="spoken">${name}、</span><span class="spoken">ゴールまで${left}マス${rest && '、1回休み'}</span></p>`
  }).join('')
}

// ---- サイコロ ----

const PIPS: Record<number, number[]> = { 1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }
const dieOf = (value: number) =>
  `<span class="die" data-value="${value}">${Array.from({ length: 9 }, (_, i) => `<i${PIPS[value].includes(i) ? ' class="pip"' : ''}></i>`).join('')}</span>`

/** 進んだ先で起きること。サイコロの下に出す。 */
function outcomeOf(steps: number) {
  const landing = landingOf(game, steps)
  if (landing === GOAL) return { kind: 'goal', picture: icon('trophy'), text: 'ゴール' }
  const kind = game.board[landing]
  return { kind, picture: LOOKS[kind].picture, text: LOOKS[kind].text || '何も起きない' }
}

/** chosen は、相手が選んだ数。 */
function showDice(chosen?: number) {
  for (const square of squares) delete square.dataset.steps
  const { dice } = game
  if (!dice) return
  const mine = game.turn === YOU
  diceElement.innerHTML = optionsOf(game).map((steps) => {
    const { kind, picture, text } = outcomeOf(steps)
    const faces = steps === dice[0] + dice[1] && dice[0] === dice[1] ? dieOf(dice[0]) + dieOf(dice[1]) : dieOf(steps)
    const inside = `<span class="faces">${faces}</span><span class="chip" data-square="${kind}">${picture}</span>`
    if (mine) squares[landingOf(game, steps)].dataset.steps = String(steps)
    return mine
      ? `<button type="button" class="choice" data-steps="${steps}" aria-label="${steps}マス進む、${text}">${inside}</button>`
      : `<div class="choice ${chosen === undefined ? '' : chosen === steps ? 'chosen' : 'unchosen'}" aria-hidden="true">${inside}</div>`
  }).join('')
}

diceElement.addEventListener('click', (event) => {
  const target = (event.target as HTMLElement).closest('button')
  if (!target) return
  if (target.id === 'roll') rollDice()
  else if (choosing()) go(Number(target.dataset.steps))
})

// ---- 進行 ----

const GAME_KEY = 'sugoroku-game'
const BOOK = { key: 'sugoroku-records', lowerIsBetter: true }
const scoreView = {
  speak: (score: number) => (score > 0 ? `${score}回でゴール` : `負け、あと${-score}マス`),
  format: (score: number) => (score > 0 ? `${score}回` : `あと${-score}マス`),
}
let game: Game = parseGame(load(GAME_KEY)) ?? createGame(Math.random)
/** 今動いている人と、休みの印。駒の動きに合わせて変える。 */
let acting = game.turn
let resting = game.resting
/** 今回が最高記録の何番目に入ったか。開き直したときは null。 */
let rank: number | null = null
/** サイコロや駒が動いている間は、選べない。 */
let moving = false

const choosing = () => !moving && game.turn === YOU && game.dice !== null && winnerOf(game) < 0

/** 先に保存するので、動きの途中で閉じても、続きから遊べる。 */
function update(changed: Game) {
  game = changed
  save(GAME_KEY, formatGame(game))
}

const say = (picture: string, text: string) => showSign(messageText, picture, text)

/** 今の番の人に、することを出す。 */
function proceed() {
  moving = false
  acting = game.turn
  resting = game.resting
  shown = [...game.positions]
  notice.hidden = true
  showPieces()
  showFast(winnerOf(game) < 0 && game.turn !== YOU)
  if (winnerOf(game) >= 0) return showResult()
  if (game.turn !== YOU) {
    say(`${toy(acting)}の番`, `${TOYS[acting].name}の番`)
    if (game.dice) showDice()
    else diceElement.innerHTML = ''
    later(THINK_MS, game.dice ? choose : rollDice)
  } else if (game.dice) askSteps()
  else {
    say('あなたの番', 'あなたの番')
    diceElement.innerHTML = `<button id="roll" type="button" aria-label="サイコロを振る">${icon('dice')}サイコロを振る</button>`
    focusDice()
  }
}

/** キーボードで遊んでいるときだけ、次に押すボタンへ焦点を移す。 */
let byKeyboard = false
window.addEventListener('keydown', () => (byKeyboard = true), true)
window.addEventListener('pointerdown', () => (byKeyboard = false), true)
const focusDice = () => byKeyboard && diceElement.querySelector('button')?.focus({ preventScroll: true })

function rollDice() {
  if (moving || game.dice) return
  moving = true
  const rolling = (value: number) => `<div class="choice rolling" aria-hidden="true"><span class="faces">${dieOf(value)}</span></div>`
  diceElement.innerHTML = rolling(5) + rolling(3)
  update(roll(game, Math.random))
  // 早送りの間は、続けて鳴るとうるさいので、止まったマスの音だけにする
  if (!fast) sound('roll')
  later(ROLL_MS, () => {
    moving = false
    if (game.turn === YOU) askSteps()
    else {
      showDice()
      later(CHOOSE_MS, choose)
    }
  })
}

function askSteps() {
  const [a, b] = game.dice!
  const text = a === b ? 'ゾロ目！ 足しても進める' : 'どちらで進む？'
  say(text, text)
  showDice()
  focusDice()
}

function choose() {
  const steps = chooseSteps(game, Math.random)
  showDice(steps)
  later(THINK_MS, () => go(steps))
}

function go(steps: number) {
  moving = true
  showDice(steps)
  for (const square of squares) delete square.dataset.steps
  for (const choice of diceElement.querySelectorAll('button')) {
    choice.disabled = true
    choice.classList.add(Number(choice.dataset.steps) === steps ? 'chosen' : 'unchosen')
  }
  const done = move(game, steps)
  const { player, landed, square, swapped, skipped } = done
  update(done.game)
  if (winnerOf(game) >= 0) rank = recordPlay(BOOK, scoreOf(game), { onlyRecent: winnerOf(game) !== YOU }).rank

  const hop = () => {
    if (shown[player] === landed) return happen()
    shown[player]++
    if (!fast) sound('step')
    showPieces()
    later(HOP_MS, hop)
  }

  /** 止まったマスの出来事。 */
  const happen = () => {
    if (square === 'plain') return rest()
    const { picture, text, sound: name } = LOOKS[square]
    const words = square === 'swap' && swapped < 0 ? '先頭なので、そのまま' : text
    tell(player, picture, words)
    if (name && words === text) sound(name)
    later(NOTICE_MS, () => {
      notice.hidden = true
      resting = resting.map((now, i) => (i === player ? square === 'rest' : now))
      const moved = game.positions.some((position, i) => position !== shown[i])
      shown = [...game.positions]
      showPieces()
      later(moved ? SLIDE_MS : 0, rest)
    })
  }

  /** 休みの人を飛ばす。 */
  const rest = () => {
    const next = skipped.shift()
    if (next === undefined) return proceed()
    acting = next
    resting = resting.map((now, i) => i !== next && now)
    showPieces()
    tell(next, icon('rest'), 'お休み')
    later(NOTICE_MS, () => {
      notice.hidden = true
      rest()
    })
  }
  hop()
}

/** 何が起きたかを、盤面の上に大きく出す。 */
function tell(player: number, picture: string, text: string) {
  notice.innerHTML = `${toy(player)}<span class="picture">${picture}</span><b>${text}</b>`
  notice.hidden = false
  say(`${toy(player)}${text}`, `${TOYS[player].name}、${text}`)
}

function showResult() {
  const winner = winnerOf(game)
  const won = winner === YOU
  const score = scoreOf(game)
  const title = won ? 'あなたの勝ち！' : `${TOYS[winner].name}の勝ち`
  element('panel-toy').innerHTML = `${won ? icon('crown') : ''}${toy(winner)}`
  element('panel-title').textContent = title
  element('panel-title').classList.toggle('good', won)
  say(title, title)
  diceElement.innerHTML = ''
  const records = loadRecords(BOOK)
  const outcome = {
    label: won ? 'サイコロを振った回数' : 'ゴールまで',
    score,
    records,
    rank: rank ?? (won ? rankOfLast(records) : -1),
    celebrate: won,
    ...scoreView,
  }
  if (rank === null) return ending.show(outcome)
  pieces[winner].classList.add('winner')
  ending.start(LOOK_MS, outcome)
}

element('again').addEventListener('click', () => {
  ending.close()
  rank = null
  for (const piece of pieces) piece.classList.remove('winner')
  update(createGame(Math.random))
  drawBoard()
  proceed()
})

setUpHelp(dialogEvents)
setUpRecords(
  () => [{ book: BOOK }],
  scoreView,
  dialogEvents,
)
drawBoard()
proceed()
