import { setUpHelp } from '../../src/help.ts'
import { icon } from '../../src/icons.ts'
import { setUpEnding } from '../../src/ending.ts'
import type { Outcome } from '../../src/ending.ts'
import { loadRecords, rankOfLast, recordPlay } from '../../src/records.ts'
import { setUpRecords } from '../../src/recordsView.ts'
import { fillIcons, showButton, showSign, showSound } from '../../src/signs.ts'
import { unlockSound } from '../../src/sound.ts'
import { load, save } from '../../src/storage.ts'
import { drawFace } from './art.ts'
import { nameOf } from './faces.ts'
import { GOAL, choose, createGame, formatGame, newcomerOf, next, parseGame, scoreOf } from './game.ts'
import type { Game } from './game.ts'
import { playSound } from './sound.ts'
import type { Sound } from './sound.ts'

fillIcons()

const element = <T extends HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!
const scoreText = element('score')
const messageText = element('message')
const stage = element('stage')
const crowd = element('crowd')
const startButton = element<HTMLButtonElement>('start')
const soundButton = element<HTMLButtonElement>('sound')

/** 終わってから、新入りを見せて、結果を出すまでの時間（ミリ秒）。 */
const LOOK_MS = 2000
/** 当てた子が喜ぶのを見せる時間（ミリ秒）。 */
const FOUND_MS = 500
/** 幕が閉じる時間と、開く時間。style.css の #curtain と合わせる。 */
const CURTAIN_MS = 260

// ---- 音 ----

const SOUND_KEY = 'newcomer-sound'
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

const sound = (name: Sound, score?: number) => soundOn && playSound(name, score)

const ending = setUpEnding(element('panel'), { sound: () => soundOn })

// ---- ゲーム ----

// 3人から始めていたころの続きは、数え方が違うので読まない
const GAME_KEY = 'newcomer-game-from-one'
let game: Game = parseGame(load(GAME_KEY)) ?? createGame(Math.random)
/** 幕が閉じてから開ききるまで。その間は選べない。 */
let changing = false

const BOOK = { key: 'newcomer-records' }
const countView = { speak: (score: number) => `${score}人`, format: (score: number) => `${score}人` }

function update(changed: Game) {
  game = changed
  save(GAME_KEY, formatGame(game))
  render()
}

/** 幕を閉じ、その後ろで change を済ませてから開く。 */
function changeBehindCurtain(change: () => Game) {
  if (changing) return
  changing = true
  stage.classList.add('closed')
  sound('curtain')
  setTimeout(() => {
    update(change())
    stage.classList.remove('closed')
    setTimeout(() => {
      changing = false
      render()
    }, CURTAIN_MS)
  }, CURTAIN_MS)
}

const goOn = () => changeBehindCurtain(() => next(game, Math.random))

function select(index: number) {
  if (changing) return
  const chosen = choose(game, index)
  if (chosen === game) return
  const finished = chosen.phase === 'over' || chosen.phase === 'cleared'
  const rank = finished ? recordPlay(BOOK, scoreOf(chosen)).rank : -1
  update(chosen)
  if (game.phase === 'found') {
    sound('found', scoreOf(game))
    setTimeout(goOn, FOUND_MS)
  } else {
    sound(game.phase === 'cleared' ? 'cleared' : 'wrong')
    ending.start(LOOK_MS, outcomeOf(rank))
  }
}

function start() {
  if (game.phase === 'ready') goOn()
}

function restart() {
  ending.close()
  changeBehindCurtain(() => createGame(Math.random))
}

/** 終わった結果。rank を省くと、残っている記録から探す。 */
function outcomeOf(rank?: number): Outcome {
  const { phase, seen, wrong } = game
  const cleared = phase === 'cleared'
  const records = loadRecords(BOOK)
  element('panel-title').hidden = !cleared
  element('panel-title').textContent = cleared ? '全員見つけた！' : ''
  const face = (index: number) => `<span role="img" aria-label="${nameOf(seen[index])}">${drawFace(seen[index])}</span>`
  return {
    label: '見つけた数',
    score: scoreOf(game),
    details: cleared || wrong === null ? [] : [['新入り', face(newcomerOf(game))], ['選んだ子', face(wrong)]],
    heading: '最高記録',
    records,
    rank: rank ?? rankOfLast(records),
    celebrate: cleared,
    ...countView,
  }
}

const isFinished = () => game.phase === 'over' || game.phase === 'cleared'

// ---- 画面 ----

const columnsFor = (count: number) => (count === 1 ? 1 : count <= 4 ? 2 : count <= 9 ? 3 : 4)

function createPerson(index: number): HTMLButtonElement {
  const button = document.createElement('button')
  button.type = 'button'
  button.innerHTML = drawFace(game.seen[index])
  button.dataset.index = String(index)
  button.addEventListener('click', () => select(index))
  return button
}

let order = ''
function render() {
  const { phase, seen, shown, wrong } = game
  // 並びが同じ間は作り直さず、キーボードで選んでいる場所を残す
  const key = JSON.stringify([shown, seen[0]])
  if (key !== order) {
    order = key
    crowd.replaceChildren(...shown.map(createPerson))
    crowd.style.setProperty('--columns', String(columnsFor(shown.length)))
    crowd.style.setProperty('--rows', String(Math.ceil(shown.length / columnsFor(shown.length))))
  }
  const revealed = phase === 'found' || isFinished()
  for (const button of crowd.querySelectorAll('button')) {
    const index = Number(button.dataset.index)
    const isNew = revealed && index === newcomerOf(game)
    const isWrong = index === wrong
    button.classList.toggle('new', isNew)
    button.classList.toggle('wrong', isWrong)
    // disabled にすると焦点が外れてしまうので、押しても何も起きないことだけを伝える
    button.setAttribute('aria-disabled', String(phase !== 'choosing' || changing))
    button.setAttribute('aria-label', `${nameOf(seen[index])}${isNew ? '（新入り）' : isWrong ? '（前からいた）' : ''}`)
  }
  crowd.dataset.phase = phase

  const score = scoreOf(game)
  showSign(scoreText, `${icon('star')}${score}`, `見つけた数 ${score}`)
  const [picture, text] = {
    ready: [`${icon('eye')}${seen.length}`, 'この子を覚えたら、始めてください'],
    choosing: [`${icon('tap')}？`, '初めて見る子を選んでください'],
    found: [icon('check'), '当たり！'],
    over: [icon('dizzy'), '前からいた子でした'],
    cleared: [`${icon('trophy')}${GOAL}`, `${GOAL}人、全員見つけました！`],
  }[phase]
  showSign(messageText, picture, text)
  messageText.dataset.phase = phase
  startButton.hidden = phase !== 'ready'
}

showButton(startButton, icon('play'), '始める')
startButton.addEventListener('click', start)
element('again').addEventListener('click', restart)
setUpHelp()
setUpRecords(() => [{ book: BOOK }], countView)
render()
// 当てた直後に閉じていたら、その次から続ける
if (game.phase === 'found') goOn()
