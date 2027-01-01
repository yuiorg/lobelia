import { setUpHelp } from '../../src/help.ts'
import { icon, levelIcon } from '../../src/icons.ts'
import { jokerNote, setUpJoker } from '../../src/joker.ts'
import { loadRecords, recordPlay } from '../../src/records.ts'
import { showRecords } from '../../src/recordsView.ts'
import { fillIcons, showButton, showSign, showSound, sign } from '../../src/signs.ts'
import { unlockSound } from '../../src/sound.ts'
import { load, save } from '../../src/storage.ts'
import { LEVELS, advance, createGame, interrupt, intervalOf, playJoker, totalOf } from './game.ts'
import type { Game, Level } from './game.ts'
import { playSound } from './sound.ts'
import type { Sound } from './sound.ts'

fillIcons()

const element = <T extends HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!
const clearedText = element('cleared')
const jokerButton = element<HTMLButtonElement>('joker')
const newButton = element<HTMLButtonElement>('new')
const soundButton = element<HTMLButtonElement>('sound')
const play = element('play')
const questionText = element('question')
const numberText = element('number')
const messageText = element('message')
const goButton = element<HTMLButtonElement>('go')
const keypad = element('keypad')
const rescue = element('rescue')
const result = element('result')
const chooser = element('chooser')
const closeButton = element<HTMLButtonElement>('close')

const LEVEL_NAMES: Record<Level, string> = { easy: 'やさしい', normal: 'ふつう', hard: 'むずかしい' }
/** 始まる前の合図の数と間隔（ミリ秒）。 */
const READY_COUNT = 3
const READY_MS = 600
/** 間隔のうち、数字を見せておく割合。残りは何も出さず、切り替わったことがわかるようにする。 */
const SHOWN = 0.8
/** 正解を見せてから、次の問題へ進むまで。 */
const RIGHT_MS = 1000
const MAX_DIGITS = 5
/** ジョーカーの効果。もう一度、ゆっくり見る。 */
const JOKER_PICTURE = icon('eye') + icon('slow')

// ---- 音 ----

const SOUND_KEY = 'flash-math-sound'
let soundOn = load(SOUND_KEY) !== 'off'
showSound(soundButton, soundOn)
soundButton.addEventListener('click', (event) => {
  // 指やマウスで押したあとに焦点が残ると、答えのつもりのEnterで音が切り替わってしまう
  if (event.detail > 0) soundButton.blur()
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

// ---- 記録 ----

const LEVEL_KEY = 'flash-math-level'
const bookOf = (level: Level) => ({ key: `flash-math-records-${level}` })
const speak = (score: number) => `${score}問`

// ---- ゲーム ----

/**
 * waiting: 止めていて、ボタンで始まる、watching: 合図か数字を見せている、answering: 答えを入れている、
 * right: 正解を見せている、missed: まちがえて、ジョーカーを使うか選んでいる、over: 終わった
 */
type Phase = 'waiting' | 'watching' | 'answering' | 'right' | 'missed' | 'over'

let game: Game = createGame(LEVELS.find((level) => level === load(LEVEL_KEY)) ?? 'easy', Math.random)
let phase: Phase = 'over'
let typed = ''
let timer = 0

const covered = () => !chooser.hidden || !result.hidden

/** 次の動きを1つだけ予約する。 */
function later(action: () => void, milliseconds: number) {
  clearTimeout(timer)
  timer = window.setTimeout(action, milliseconds)
}

function setPhase(next: Phase) {
  clearTimeout(timer)
  phase = next
  play.dataset.phase = phase
  const { cleared, numbers, replaying, joker } = game
  showSign(clearedText, `${icon('check')}${cleared}`, `正解 ${cleared}問`)
  showSign(
    questionText,
    `${replaying ? icon('joker') : ''}${icon('cards')}×${numbers.length}`,
    `${replaying ? 'ジョーカーで見直し、' : ''}数字は${numbers.length}個`,
  )
  // 使えるのは、答えを考えている間。まちがえた後は、下に出すボタンで使う
  jokerButton.disabled = joker || phase !== 'answering'
  goButton.hidden = phase !== 'waiting'
  keypad.hidden = phase === 'missed'
  rescue.hidden = phase !== 'missed'
  for (const button of keypad.querySelectorAll('button')) button.disabled = phase !== 'answering'
}

/** 合図を出してから、数字を順に見せる。 */
function watch() {
  typed = ''
  setPhase('watching')
  showSign(messageText, '', '')
  countDown(READY_COUNT)
}

function countDown(rest: number) {
  numberText.innerHTML = '<i></i>'.repeat(rest)
  if (rest === 0) {
    flash(0)
    return
  }
  sound('ready')
  later(() => countDown(rest - 1), READY_MS)
}

function flash(index: number) {
  if (index === game.numbers.length) {
    setPhase('answering')
    showTyped()
    return
  }
  const interval = intervalOf(game)
  numberText.textContent = String(game.numbers[index])
  sound('flash')
  later(() => {
    numberText.textContent = ''
    later(() => flash(index + 1), interval * (1 - SHOWN))
  }, interval * SHOWN)
}

/** 見ている途中で止める。答えを考えている間は、時間の制限がないので何もしない。 */
function pause() {
  if (phase === 'watching') game = interrupt(game, Math.random)
  else if (phase === 'right') game = advance(game, Math.random)
  else return
  setPhase('waiting')
  numberText.textContent = ''
  showSign(messageText, '', '')
}

function showTyped() {
  numberText.innerHTML = typed || sign('？', '答えを入れてください')
}

function type(key: string) {
  if (phase !== 'answering' || covered()) return
  if (key === 'enter') {
    if (typed !== '') answer()
    return
  }
  if (key === 'delete') typed = typed.slice(0, -1)
  else if (typed.length < MAX_DIGITS) typed = typed === '0' ? key : typed + key
  sound('key')
  showTyped()
}

function answer() {
  if (Number(typed) === totalOf(game)) {
    setPhase('right')
    // 進む前に、増えた正解の数を見せる
    showSign(clearedText, `${icon('check')}${game.cleared + 1}`, `正解 ${game.cleared + 1}問`)
    showSign(messageText, icon('check'), '正解')
    sound('right')
    later(() => {
      game = advance(game, Math.random)
      watch()
    }, RIGHT_MS)
    return
  }
  if (game.joker) {
    finish()
    return
  }
  setPhase('missed')
  showSign(messageText, icon('close'), 'ちがいます')
  sound('miss')
  // キーボードだけでも選べるようにする。続けて押したEnterで使ってしまわないように、終わるほうにも焦点は置かない
  rescue.tabIndex = -1
  rescue.focus({ preventScroll: true })
}

function rescueByJoker() {
  game = playJoker(game)
  sound('joker')
  watch()
}

function finish() {
  setPhase('over')
  const { level, cleared, joker, numbers } = game
  const { records, rank } = recordPlay(bookOf(level), { score: cleared, joker })
  showSign(
    element('result-title'),
    `${levelIcon(LEVELS.indexOf(level))}${icon('check')}${cleared}`,
    `${LEVEL_NAMES[level]}の結果、正解 ${cleared}問`,
  )
  const sum = `${numbers.join(' + ')} = `
  const wrong = typed ? `${icon('close')}<s>${typed}</s>` : ''
  showSign(element('result-sum'), `<span>${sum}<b>${totalOf(game)}</b></span>${wrong}`, `${sum}${totalOf(game)}、入れた答えは${typed}`)
  showRecords(element('result-records'), records, { speak, rank })
  result.hidden = false
  play.inert = true
  sound(rank === 0 ? 'best' : 'finish')
  element('again').focus({ preventScroll: true })
}

function begin(level: Level) {
  save(LEVEL_KEY, level)
  game = createGame(level, Math.random)
  chooser.hidden = result.hidden = true
  play.inert = result.inert = false
  watch()
}

// ---- 数字のキー ----

const KEYS = ['7', '8', '9', '4', '5', '6', '1', '2', '3', 'delete', '0', 'enter']
const KEY_NAMES: Record<string, string> = { delete: '1文字消す', enter: '答える' }
for (const key of KEYS) {
  const button = document.createElement('button')
  button.type = 'button'
  button.dataset.key = key
  if (KEY_NAMES[key]) {
    showButton(button, icon(key === 'delete' ? 'back' : 'check'), KEY_NAMES[key])
  } else button.textContent = key
  // 離すのを待たずに、触れたらすぐ入れる
  button.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return
    event.preventDefault()
    type(key)
  })
  // キーボードや読み上げの機能から押されたとき
  button.addEventListener('click', (event) => event.detail === 0 && type(key))
  keypad.append(button)
}

window.addEventListener('keydown', (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return
  if (event.key === 'Escape') {
    if (chooser.hidden) showChooser()
    else closeChooser()
    return
  }
  if (phase !== 'answering' || covered()) return
  if (/^[0-9]$/.test(event.key)) type(event.key)
  else if (event.key === 'Backspace') type('delete')
  // ほかのボタンを選んでいるときのEnterは、そのボタンを押す操作にする
  else if (event.key === 'Enter' && !(event.target instanceof HTMLElement && event.target.closest('button, a'))) type('enter')
  else return
  event.preventDefault()
})

// ---- 難しさを選ぶ ----

const option = (level: Level) => chooser.querySelector<HTMLInputElement>(`input[value="${level}"]`)!
const chosen = () => LEVELS.find((level) => option(level).checked)!
const showChosenRecords = () => showRecords(element('chooser-records'), loadRecords(bookOf(chosen())), { speak })
element('levels').addEventListener('change', showChosenRecords)

function showChooser() {
  if (!chooser.hidden) return
  pause()
  option(game.level).checked = true
  showChosenRecords()
  // 途中のゲームがあるときだけ、戻れるようにする
  closeButton.hidden = phase === 'over'
  chooser.hidden = false
  play.inert = result.inert = true
  jokerButton.disabled = true
  option(game.level).focus({ preventScroll: true })
}

function closeChooser() {
  if (chooser.hidden || closeButton.hidden) return
  chooser.hidden = true
  play.inert = false
  jokerButton.disabled = game.joker || phase !== 'answering'
  // 焦点をボタンに残すと、答えのつもりのEnterで、またこの画面が出てしまう
  ;(document.activeElement as HTMLElement | null)?.blur()
}

newButton.addEventListener('click', showChooser)
element('change').addEventListener('click', showChooser)
element('start').addEventListener('click', () => begin(chosen()))
element('again').addEventListener('click', () => begin(game.level))
closeButton.addEventListener('click', closeChooser)
goButton.addEventListener('click', watch)
showButton(element('rescue-joker'), jokerNote(JOKER_PICTURE), 'ジョーカーでもう一度ゆっくり見る。この回は最高記録に載りません')
element('rescue-joker').addEventListener('click', rescueByJoker)
element('give-up').addEventListener('click', finish)
chooser.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || !(event.target instanceof HTMLInputElement)) return
  event.preventDefault()
  begin(chosen())
})

document.addEventListener('visibilitychange', () => document.hidden && pause())
setUpHelp({ onOpen: pause })
setUpJoker({ effect: 'もう一度ゆっくり見る', picture: JOKER_PICTURE, onUse: rescueByJoker })

showChooser()
