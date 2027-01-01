import { parseBest } from '../../src/best.ts'
import { countDown } from '../../src/countdown.ts'
import { recordPlay } from '../../src/records.ts'
import type { RecordBook } from '../../src/records.ts'
import { setUpRecords } from '../../src/recordsView.ts'
import { unlockSound } from '../../src/sound.ts'
import { swipeDirection } from '../../src/swipe.ts'
import type { Direction } from '../../src/swipe.ts'
import { load, save } from '../../src/storage.ts'
import { FLICK_ROWS } from './flick.ts'
import type { FlickKey } from './flick.ts'
import { LIMIT_MS, createGame, isOver, nextKey, press, summarize, tick, wordOf } from './game.ts'
import type { Game, Method } from './game.ts'
import { restKeys } from './romaji.ts'
import { playSound } from './sound.ts'
import type { Sound } from './sound.ts'
import { LEVELS, WORDS } from './words.ts'
import type { Level } from './words.ts'
import { setUpHelp } from '../../src/help.ts'
import { icon } from '../../src/icons.ts'
import { fillIcons, showSign, showSound } from '../../src/signs.ts'

fillIcons()

const element = <T extends HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!
const scoreText = element('score')
const newButton = element<HTMLButtonElement>('new')
const guideButton = element<HTMLButtonElement>('guide')
const soundButton = element<HTMLButtonElement>('sound')
const play = element('play')
const bar = play.querySelector<HTMLElement>('#bar i')!
const timeText = element('time')
const wordBox = element('word')
const textText = element('text')
const kanaText = element('kana')
const romajiText = element('romaji')
const gainText = element('gain')
const messageText = element('message')
const goButton = element<HTMLButtonElement>('go')
const keyboard = element('keyboard')
const flickboard = element('flick')
const result = element('result')
const chooser = element('chooser')
const closeButton = element<HTMLButtonElement>('close')

const LEVEL_NAMES: Record<Level, string> = { easy: 'やさしい', normal: 'ふつう', hard: 'むずかしい' }
/** 残りの時間を描き直す間隔（ミリ秒）。 */
const TICK_MS = 100
/** 残りがこれより少なくなったら、色を変えて知らせる。 */
const HURRY_MS = 10_000
/** 打っている勢いで結果の画面のボタンを押さないように、少し待ってから出す。 */
const RESULT_MS = 1200
const FLASH_MS = 120
/** この距離（画面上のpx）だけ指がすべったら、フリックとみなす。 */
const FLICK_DISTANCE = 16

const keyLabel = (key: string) => (key === '-' ? 'ー' : key.toUpperCase())

// ---- 音と案内の設定 ----

const SOUND_KEY = 'typing-sound'
const GUIDE_KEY = 'typing-guide'
let soundOn = load(SOUND_KEY) !== 'off'
let guideOn = load(GUIDE_KEY) !== 'off'

function showSettings() {
  showSound(soundButton, soundOn)
  guideButton.innerHTML = `${icon('bulb')}ヒント ${guideOn ? 'オン' : 'オフ'}`
  guideButton.setAttribute('aria-label', `ヒント ${guideOn ? 'オン' : 'オフ'}`)
  guideButton.setAttribute('aria-pressed', String(guideOn))
}
showSettings()

soundButton.addEventListener('click', () => {
  soundOn = !soundOn
  showSettings()
  if (soundOn) unlockSound()
  save(SOUND_KEY, soundOn ? 'on' : 'off')
})
guideButton.addEventListener('click', () => {
  guideOn = !guideOn
  showSettings()
  showNextKey()
  messageText.textContent = guideOn ? '次に押すキーに、色を付けます' : '次に押すキーの色を、消しました'
  save(GUIDE_KEY, guideOn ? 'on' : 'off')
})

// 指では、触れたときではなく離したときに、音を鳴らしてよい操作とみなされる
for (const type of ['keydown', 'pointerdown', 'pointerup']) {
  // 音がオフの間は、スマホで流している音楽などを止めないように、何もしない
  window.addEventListener(type, () => soundOn && unlockSound(), true)
}

const sound = (name: Sound) => soundOn && playSound(name)

// ---- 記録 ----

const LEVEL_KEY = 'typing-level'
const METHOD_KEY = 'typing-method'
/** 打ち方で点の取りやすさが違うので、記録を分ける。 */
const bestKey = (level: Level, method: Method) => `typing-best-${method === 'flick' ? 'flick-' : ''}${level}`
/** 保存が禁止されているブラウザでも、開いている間は記録を残す。 */
const bests = new Map<string, number>()
const bestOf = (level: Level, method: Method) => {
  const key = bestKey(level, method)
  return Math.max(parseBest(load(key)), bests.get(key) ?? 0)
}

const recordBook = (level: Level, method: Method): RecordBook => ({
  key: `typing-records-${method === 'flick' ? 'flick-' : ''}${level}`,
  oldBest: bestOf(level, method),
})

// ---- ゲーム ----

let level: Level = LEVELS.find((level) => level === load(LEVEL_KEY)) ?? 'easy'

/** 指で触れる画面がなければフリックはできないので、ローマ字だけにする。 */
const canFlick = matchMedia('(any-pointer: coarse)').matches
element('methods').hidden = !canFlick
const METHOD_NAMES: Record<Method, string> = { flick: 'フリック', romaji: 'QWERTY' }
/** 打ち方を選べる端末では、どちらの打ち方かも添える。 */
const nameOf = (level: Level, method: Method) => `${canFlick ? `${METHOD_NAMES[method]} ` : ''}${LEVEL_NAMES[level]}`
/** スマホやタブレットでは、選ぶまでフリックにしておく。 */
const firstMethod = (): Method => {
  if (!canFlick) return 'romaji'
  const saved = load(METHOD_KEY)
  if (saved === 'romaji' || saved === 'flick') return saved
  return matchMedia('(pointer: coarse)').matches ? 'flick' : 'romaji'
}
let game: Game = createGame(WORDS[level], Math.random, firstMethod())
/** 難しさを選んで始めたか。結果が出たら false に戻る。 */
let playing = false
/** 時間を数え始めた、または最後に数えた時刻。止まっている間は null。 */
let countedAt: number | null = null
let ticker = 0
let resultTimer = 0
let cancelCountdown = () => {}

const covered = () => !chooser.hidden || !result.hidden

function count() {
  if (countedAt === null) return
  const now = performance.now()
  game = tick(game, now - countedAt)
  countedAt = now
  showTime()
  if (isOver(game)) finish()
}

/** カウントダウンのあとに、時間を動かす。それまでは言葉を見せず、打てないようにする。 */
function run() {
  stop()
  goButton.hidden = true
  messageText.textContent = ''
  cancelCountdown = countDown(wordBox, {
    sound: () => soundOn,
    onDone() {
      countedAt = performance.now()
      ticker = window.setInterval(count, TICK_MS)
      showHold()
    },
  })
  showHold()
}

function stop() {
  cancelCountdown()
  clearInterval(ticker)
  countedAt = null
}

/** 始まる前と止めている間は、言葉と次のキーを隠す。 */
function showHold() {
  play.classList.toggle('hold', playing && countedAt === null)
  showNextKey()
}

/** 時間を止める。「続ける」を押すと、カウントダウンからまた動き出す。 */
function pause() {
  releaseFlick()
  count()
  if (!playing) return
  stop()
  showHold()
  goButton.hidden = false
  messageText.textContent = '止めています'
}

function type(key: string) {
  if (countedAt === null || covered()) return
  messageText.textContent = ''
  // 前に数えてから今までの間に時間が切れていたら、この1打は入れない
  count()
  if (!playing) return
  const pressed = press(game, key)
  game = pressed.game
  flash(key, pressed.result === 'miss')
  wordBox.classList.remove('missed')
  if (pressed.result === 'miss') {
    restartAnimation(wordBox, 'missed')
    sound('miss')
  } else if (pressed.result === 'clear') {
    gainText.innerHTML = `${pressed.clean ? `${icon('check')}×2 ` : ''}+${pressed.gained}`
    restartAnimation(gainText, 'pop')
    sound(pressed.clean ? 'perfect' : 'clear')
  } else sound('hit')
  render()
}

function restartAnimation(target: HTMLElement, name: string) {
  target.classList.remove(name)
  void target.offsetWidth
  target.classList.add(name)
}

function finish() {
  stop()
  releaseFlick()
  playing = false
  showNextKey()
  const key = bestKey(level, game.method)
  const best = bestOf(level, game.method)
  const isBest = game.score > best
  recordPlay(recordBook(level, game.method), game.score)
  if (isBest) {
    bests.set(key, game.score)
    save(key, String(game.score))
  }
  messageText.textContent = 'そこまで！'
  sound('finish')
  resultTimer = window.setTimeout(() => showResult(best, isBest), RESULT_MS)
}

function showResult(best: number, isBest: boolean) {
  const { perSecond, accuracy, weak } = summarize(game)
  element('result-title').textContent = nameOf(level, game.method)
  showSign(element('result-score'), `${icon('star')}${game.score}`, `${game.score}点`)
  const bestText = element('result-best')
  showSign(bestText, `${icon('crown')}${isBest ? '' : best}`, isBest ? '最高得点です！' : `最高得点 ${best}点`)
  bestText.classList.toggle('new', isBest)
  showSign(element('result-words'), String(game.cleared), `${game.cleared}個`)
  showSign(element('result-speed'), `${perSecond}/s`, `${perSecond}打/秒`)
  element('result-accuracy').textContent = `${accuracy}%`
  const missed = weak.map(keyLabel)
  showSign(
    element('result-weak'),
    `${icon('close')}${missed.map((key) => `<kbd>${key}</kbd>`).join('')}`,
    missed.length > 0 ? `まちがえやすかったキー: ${missed.join('、')}` : '',
  )
  result.hidden = false
  showControls()
  play.inert = true
  if (isBest) sound('best')
  if (chooser.hidden) element('again').focus({ preventScroll: true })
  else result.inert = true
}

function begin(next: Level, method: Method) {
  stop()
  releaseFlick()
  clearTimeout(resultTimer)
  level = next
  save(LEVEL_KEY, level)
  game = createGame(WORDS[level], Math.random, method)
  playing = true
  chooser.hidden = result.hidden = true
  showControls()
  play.inert = result.inert = false
  gainText.textContent = ''
  wordBox.classList.remove('missed')
  render()
  showTime()
  run()
}

// ---- 画面 ----

/** 「やり直す」と「ヒント」は、遊んでいる間だけ出す。ほかの画面では、押しても何も変わらない。 */
function showControls() {
  // 場所は空けておき、画面の高さが変わらないようにする
  newButton.style.visibility = guideButton.style.visibility = covered() ? 'hidden' : ''
}

function showTime() {
  bar.style.transform = `scaleX(${game.remaining / LIMIT_MS})`
  const seconds = Math.ceil(game.remaining / 1000)
  showSign(timeText, `${icon('clock')}${seconds}`, `${seconds}秒`)
  play.classList.toggle('hurry', game.remaining <= HURRY_MS)
}

function setPart(parent: HTMLElement, name: string, text: string) {
  parent.querySelector(`.${name}`)!.textContent = text
}

function render() {
  const { typing, method } = game
  const flicking = method === 'flick'
  play.classList.toggle('flicking', flicking)
  keyboard.hidden = flicking
  flickboard.hidden = !flicking
  romajiText.hidden = flicking
  scoreText.textContent = String(game.score)
  textText.textContent = wordOf(game).text
  setPart(kanaText, 'done', typing.kana.slice(0, typing.position))
  // フリックでは、かなのほうに次の字の印を付ける
  const next = typing.position + (flicking ? 1 : 0)
  setPart(kanaText, 'next', typing.kana.slice(typing.position, next))
  setPart(kanaText, 'rest', typing.kana.slice(next))
  // 「が」の「か」まで打ったところ
  kanaText.classList.toggle('half', flicking && typing.current !== '')
  if (!flicking) {
    const rest = restKeys(typing)
    setPart(romajiText, 'done', typing.typed)
    setPart(romajiText, 'next', rest[0])
    setPart(romajiText, 'rest', rest.slice(1))
  }
  showNextKey()
}

const ROWS = ['qwertyuiop', 'asdfghjkl-', 'zxcvbnm']
/** 打つ字と、それが載っているキー。 */
const keys = new Map<string, HTMLButtonElement>()
for (const letters of ROWS) {
  const row = document.createElement('div')
  row.className = 'row'
  for (const key of letters) {
    const button = document.createElement('button')
    button.type = 'button'
    // 本物のキーボードで遊ぶときに、Tabキーで1つずつ止まらないようにする
    button.tabIndex = -1
    button.innerHTML = `<span>${keyLabel(key)}</span>`
    // 離すのを待たずに、触れたらすぐ打つ
    button.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return
      event.preventDefault()
      type(key)
    })
    // 読み上げの機能などから押されたとき
    button.addEventListener('click', (event) => event.detail === 0 && type(key))
    keys.set(key, button)
    row.append(button)
  }
  keyboard.append(row)
}

// ---- フリックのキーボード ----

const DIRECTIONS: readonly (Direction | null)[] = [null, 'left', 'up', 'right', 'down']
/** フリックのキーの中の、それぞれの字。次にすべらせる向きを示すのに使う。 */
const petals = new Map<string, HTMLElement>()

type Flick = { id: number; key: FlickKey; button: HTMLButtonElement; x: number; y: number; letter: string }
let flick: Flick | null = null

for (const letters of FLICK_ROWS) {
  for (const key of letters) {
    if (!key) continue
    const button = document.createElement('button')
    button.type = 'button'
    button.tabIndex = -1
    button.setAttribute('aria-label', key[0])
    const cap = document.createElement('span')
    key.forEach((letter, i) => {
      if (!letter) return
      const petal = document.createElement('i')
      petal.className = DIRECTIONS[i] ?? 'center'
      petal.textContent = letter
      petals.set(letter, petal)
      keys.set(letter, button)
      cap.append(petal)
    })
    button.append(cap)
    button.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return
      event.preventDefault()
      // 速く打つと、前の指を離す前に次のキーに触れる。前の字は、そのときに決める
      commitFlick()
      if (countedAt === null || covered()) return
      button.setPointerCapture(event.pointerId)
      flick = { id: event.pointerId, key, button, x: event.clientX, y: event.clientY, letter: key[0] }
      showFlick()
    })
    button.addEventListener('pointermove', (event) => moveFlick(event))
    button.addEventListener('pointerup', (event) => {
      moveFlick(event)
      if (flick?.id === event.pointerId) commitFlick()
    })
    button.addEventListener('pointercancel', (event) => flick?.id === event.pointerId && releaseFlick())
    // 読み上げの機能などから押されたとき
    button.addEventListener('click', (event) => event.detail === 0 && type(key[0]))
    flickboard.append(button)
  }
}

function moveFlick({ pointerId, clientX, clientY }: PointerEvent) {
  if (flick?.id !== pointerId) return
  const direction = swipeDirection(clientX - flick.x, clientY - flick.y, FLICK_DISTANCE)
  flick.letter = flick.key[DIRECTIONS.indexOf(direction)]
  showFlick()
}

/** 今離すと打てる字を、指に隠れないようにキーの上に出す。 */
function showFlick() {
  if (!flick) return
  flick.button.dataset.pop = flick.letter
  flick.button.classList.toggle('pressed', flick.letter !== '')
}

function releaseFlick() {
  flick?.button.classList.remove('pressed')
  flick = null
}

/** 字のない向きへすべらせたときは、何も打たない。 */
function commitFlick() {
  const letter = flick?.letter
  releaseFlick()
  if (letter) type(letter)
}

function showNextKey() {
  const next = guideOn && countedAt !== null ? nextKey(game) : null
  const button = next === null ? undefined : keys.get(next)
  for (const other of keys.values()) other.classList.toggle('next', other === button)
  for (const [letter, petal] of petals) petal.classList.toggle('aim', letter === next)
}

/** 打ったキーを、少しの間だけ光らせる。 */
function flash(key: string, wrong: boolean) {
  const button = keys.get(key)
  if (!button) return
  const name = wrong ? 'wrong' : 'down'
  button.classList.add(name)
  setTimeout(() => button.classList.remove(name), FLASH_MS)
}

// ---- 難しさを選ぶ ----

const option = (value: Level | Method) => chooser.querySelector<HTMLInputElement>(`input[value="${value}"]`)!
const chosenMethod = (): Method => (option('flick').checked ? 'flick' : 'romaji')

function showBests() {
  for (const level of LEVELS) {
    const best = bestOf(level, chosenMethod())
    showSign(option(level).parentElement!.querySelector('.best')!, `${icon('crown')}${best}`, best > 0 ? `最高 ${best}点` : '')
  }
}
element('methods').addEventListener('change', showBests)

function showChooser() {
  if (!chooser.hidden) return
  pause()
  option(level).checked = true
  option(game.method).checked = true
  showBests()
  // 途中のゲームがあるときだけ、戻れるようにする
  closeButton.hidden = !playing
  chooser.hidden = false
  showControls()
  play.inert = result.inert = true
  option(level).focus({ preventScroll: true })
}

function closeChooser() {
  if (chooser.hidden || closeButton.hidden) return
  chooser.hidden = true
  showControls()
  play.inert = false
  // 隠れる前に選んでいたボタンに焦点が残ると、打つつもりのキーで動いてしまう
  ;(document.activeElement as HTMLElement | null)?.blur()
  run()
}

function start() {
  const method = chosenMethod()
  save(METHOD_KEY, method)
  begin(LEVELS.find((level) => option(level).checked)!, method)
}

newButton.addEventListener('click', showChooser)
element('change').addEventListener('click', showChooser)
element('start').addEventListener('click', start)
closeButton.addEventListener('click', closeChooser)
goButton.addEventListener('click', run)
element('again').addEventListener('click', () => begin(level, game.method))
chooser.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || !(event.target instanceof HTMLInputElement)) return
  event.preventDefault()
  start()
})

/** 日本語入力がオンのときは、文字の代わりに Process などが届くので、キーの位置から読む。 */
function letterOf({ key, code }: KeyboardEvent): string | null {
  if (/^[a-z-]$/i.test(key)) return key.toLowerCase()
  if (key !== 'Process' && key !== 'Unidentified') return null
  if (code === 'Minus') return '-'
  return /^Key[A-Z]$/.test(code) ? code[3].toLowerCase() : null
}

window.addEventListener('keydown', (event) => {
  // Ctrl+R など、ブラウザの操作は妨げない
  if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return
  if (event.key === 'Escape') {
    if (chooser.hidden) showChooser()
    else closeChooser()
    return
  }
  // 止めているときは、Enterキーかスペースキーでも続けられる。ボタンを選んでいるときは、そのボタンを押す操作にする
  const onButton = event.target instanceof HTMLElement && event.target.closest('button, a')
  if ((event.key === 'Enter' || event.key === ' ') && !goButton.hidden && !covered() && !onButton) {
    event.preventDefault()
    run()
    return
  }
  const letter = letterOf(event)
  if (!letter || game.method !== 'romaji' || countedAt === null || covered()) return
  event.preventDefault()
  type(letter)
})

document.addEventListener('visibilitychange', () => document.hidden && pause())
setUpHelp({ onOpen: pause })
// 選ぶ画面が出ていれば、そこで選んでいる打ち方の記録を見せる
setUpRecords(
  () => {
    const method = chooser.hidden ? game.method : chosenMethod()
    return LEVELS.map((level) => ({
      book: recordBook(level, method),
      picture: nameOf(level, method),
      name: nameOf(level, method),
    }))
  },
  { speak: (score) => `${score}点` },
  { onOpen: pause },
)

render()
showTime()
showChooser()
