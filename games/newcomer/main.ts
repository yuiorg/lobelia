import { setUpHelp } from '../../src/help.ts'
import { icon } from '../../src/icons.ts'
import { jokerNote, setUpJoker } from '../../src/joker.ts'
import { loadRecords, recordPlay } from '../../src/records.ts'
import type { Records } from '../../src/records.ts'
import { showRecords } from '../../src/recordsView.ts'
import { fillIcons, showButton, showSign, showSound } from '../../src/signs.ts'
import { unlockSound } from '../../src/sound.ts'
import { load, save } from '../../src/storage.ts'
import { drawFace } from './art.ts'
import { nameOf } from './faces.ts'
import { GOAL, JOKER_LEFT, canUseJoker, choose, createGame, formatGame, newcomerOf, next, parseGame, scoreOf, useJoker, usedJoker } from './game.ts'
import type { Game } from './game.ts'
import { playSound } from './sound.ts'
import type { Sound } from './sound.ts'

fillIcons()

const element = <T extends HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!
const scoreText = element('score')
const noteText = element('note')
const messageText = element('message')
const stage = element('stage')
const crowd = element('crowd')
const startButton = element<HTMLButtonElement>('start')
const jokerButton = element<HTMLButtonElement>('joker')
const jokersText = element('jokers')
const recordsBox = element('records')
const soundButton = element<HTMLButtonElement>('sound')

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

// ---- ゲーム ----

const GAME_KEY = 'newcomer-game'
let game: Game = parseGame(load(GAME_KEY)) ?? createGame(Math.random)
/** 幕が閉じてから開ききるまで。その間は選べない。 */
let changing = false

const BOOK = { key: 'newcomer-records' }
/** 始める前と終わったあとに見せる記録。rank は、終わった回が最高記録の何番目に入ったか。 */
let result: { records: Records; rank?: number } = { records: loadRecords(BOOK) }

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
  if (finished) result = recordPlay(BOOK, { score: scoreOf(chosen), joker: usedJoker(chosen) })
  update(chosen)
  if (game.phase === 'found') {
    sound('found', scoreOf(game))
    setTimeout(goOn, FOUND_MS)
  } else {
    sound(game.phase === 'cleared' ? 'cleared' : 'wrong')
    startButton.focus({ preventScroll: true })
  }
}

/** 始めるボタンは、終わったあとは「もう一度」になる。 */
function start() {
  if (game.phase === 'ready') goOn()
  else if (isFinished()) {
    changeBehindCurtain(() => {
      result = { records: loadRecords(BOOK) }
      return createGame(Math.random)
    })
  }
}

const isFinished = () => game.phase === 'over' || game.phase === 'cleared'

// ---- 画面 ----

const columnsFor = (count: number) => (count <= 4 ? 2 : count <= 9 ? 3 : 4)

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
  const { phase, seen, shown, ruledOut, wrong } = game
  // 並びが同じ間は作り直さず、キーボードで選んでいる場所を残す
  const key = JSON.stringify([shown, seen.slice(0, 3)])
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
    button.classList.toggle('out', ruledOut.includes(index))
    // disabled にすると焦点が外れてしまうので、押しても何も起きないことだけを伝える
    button.setAttribute('aria-disabled', String(phase !== 'choosing' || changing || ruledOut.includes(index)))
    button.setAttribute('aria-label', `${nameOf(seen[index])}${isNew ? '（新入り）' : isWrong ? '（前からいた）' : ''}`)
  }
  crowd.dataset.phase = phase

  const score = scoreOf(game)
  showSign(scoreText, `${icon('star')}${score}`, `見つけた数 ${score}`)
  noteText.hidden = !usedJoker(game)
  const [picture, text] = {
    ready: [`${icon('eye')}${seen.length}`, 'この3人を覚えたら、始めてください'],
    choosing: [`${icon('tap')}？`, '初めて見る子を選んでください'],
    found: [icon('check'), '当たり！'],
    over: [icon('dizzy'), '前からいた子でした'],
    cleared: [`${icon('trophy')}${GOAL}`, `${GOAL}人、全員見つけました！`],
  }[phase]
  showSign(messageText, picture, text)
  messageText.dataset.phase = phase
  const waiting = phase === 'ready' || isFinished()
  recordsBox.hidden = !waiting
  if (waiting) showRecords(recordsBox, result.records, { speak: (score) => `${score}人`, rank: result.rank })
  jokerButton.hidden = jokersText.hidden = waiting
  jokerButton.disabled = changing || !canUseJoker(game)
  showSign(jokersText, `×${game.jokers}`, `ジョーカーは残り${game.jokers}つ`)
  startButton.hidden = !waiting
  if (phase === 'ready') showButton(startButton, icon('play'), '始める')
  else showButton(startButton, icon('retry'), 'もう一度')
}

startButton.addEventListener('click', start)
noteText.innerHTML = jokerNote()
setUpJoker({
  effect: `${JOKER_LEFT}人に絞る`,
  picture: `${icon('person')}${JOKER_LEFT}`,
  onUse() {
    const narrowed = useJoker(game, Math.random)
    if (changing || narrowed === game) return
    sound('joker')
    update(narrowed)
  },
})
setUpHelp()
render()
// 当てた直後に閉じていたら、その次から続ける
if (game.phase === 'found') goOn()
