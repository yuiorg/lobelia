import { setUpDialog } from '../../src/dialog.ts'
import { setUpHelp } from '../../src/help.ts'
import { fillIcons, showSound } from '../../src/signs.ts'
import acorn from '../../src/site/acorn.svg'
import button from '../../src/site/button.svg'
import clip from '../../src/site/clip.svg'
import crayon from '../../src/site/crayon.svg'
import eraser from '../../src/site/eraser.svg'
import marble from '../../src/site/marble.svg'
import pencil from '../../src/site/pencil.svg'
import star from '../../src/site/star.svg'
import { unlockSound } from '../../src/sound.ts'
import { load, save } from '../../src/storage.ts'
import { MAX_PEOPLE, MIN_PEOPLE, ROWS, createRound, isHidden, parseRound, pathFrom, pathLength, pathUntil, resultOf, toggleBar } from './kuji.ts'
import type { Bar, Point, Round } from './kuji.ts'
import { MAX_LENGTH, clampPeople, defaultResult, isHit, parseSetup, resultText } from './setup.ts'
import type { Kind } from './setup.ts'
import { playSound } from './sound.ts'
import type { Sound } from './sound.ts'

fillIcons()

const element = <T extends Element = HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!
const paper = element('paper')
const allButton = element<HTMLButtonElement>('all')
const againButton = element<HTMLButtonElement>('again')
const soundButton = element<HTMLButtonElement>('sound')

/** 一覧の引き出しに転がっている物を、1人に1つずつ使う。色は、たどる線の色。 */
const TOYS = [
  { name: 'ビー玉', image: marble, color: '#ee7b22' },
  { name: 'どんぐり', image: acorn, color: '#4f8a3a' },
  { name: 'ボタン', image: button, color: '#7a4fa3' },
  { name: '星', image: star, color: '#d9a400' },
  { name: '消しゴム', image: eraser, color: '#2f6fc4' },
  { name: 'クリップ', image: clip, color: '#e0559b' },
  { name: 'クレヨン', image: crayon, color: '#35b5d8', slant: true },
  { name: '鉛筆', image: pencil, color: '#8a5a33', slant: true },
]

/** 1人がたどる速さ。図の縦1段を進む時間（ミリ秒）。 */
const ROW_MS = 190
/** 大勢で同時に進むときに、渡る音が重なりすぎないようにする間隔（ミリ秒）。 */
const CROSS_SOUND_MS = 90

// ---- 音 ----

const SOUND_KEY = 'amidakuji-sound'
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

// ---- くじ ----

// 名前と結果は、この端末に保存するだけで、どこへも送らない
const SETUP_KEY = 'amidakuji-setup'
const ROUND_KEY = 'amidakuji-round'
const setup = parseSetup(load(SETUP_KEY))
let round: Round = parseRound(load(ROUND_KEY), setup.people) ?? createRound(setup.people)

const saveSetup = () => save(SETUP_KEY, JSON.stringify(setup))
const saveRound = () => save(ROUND_KEY, JSON.stringify(round))

/** 今たどっている人。 */
type Run = { lane: number; points: Point[]; length: number; startedAt: number; crossed: number }
let runs: Run[] = []
let lastCross = 0

const lanes = () => Array.from({ length: round.people }, (_, lane) => lane)
const started = () => runs.length > 0 || round.done.length > 0
const finished = () => round.done.length === round.people
const isWaiting = (lane: number) => !round.done.includes(lane) && !runs.some((run) => run.lane === lane)
const nameOf = (lane: number) => setup.names[lane] || TOYS[lane].name

// ---- 画面 ----

const create = <T extends keyof HTMLElementTagNameMap>(tag: T, className = '', text = '') => {
  const created = document.createElement(tag)
  created.className = className
  created.textContent = text
  return created
}

function toy(lane: number): HTMLElement {
  const { image, color, slant } = TOYS[lane]
  const created = create('span', slant ? 'toy slant' : 'toy')
  created.style.setProperty('--color', color)
  const img = create('img')
  img.src = image
  img.alt = ''
  created.append(img)
  return created
}

/** 縦書きの文。「1番」「10番」の数字は、横倒しにせず、1文字分にまとめて立てる。 */
function showVertical(target: HTMLElement, text: string) {
  target.replaceChildren(...text.split(/((?<!\d)\d{1,2}(?!\d))/).map((part, i) => (i % 2 === 1 ? create('span', 'upright', part) : part)))
}

const barPath = ({ gap, row, tilt: [left, right] }: Bar) => `M${gap} ${row + left}L${gap + 1} ${row + right}`
const line = (d: string, color = '') => `<path d="${d}"${color && ` stroke="${color}"`} />`
const trail = (points: readonly Point[], color: string) => line(`M${points.map(({ x, y }) => `${x} ${y}`).join('L')}`, color)

function place(target: HTMLElement, { x, y }: Point) {
  target.style.left = `${((x + 0.5) / round.people) * 100}%`
  target.style.top = `${((y + 1) / (ROWS + 1)) * 100}%`
}

const startButtons: HTMLButtonElement[] = []
const goals: HTMLElement[] = []
const runners = new Map<number, HTMLElement>()

/** 人数が変わったときと、新しいくじにしたときに、紙を作り直す。 */
function build() {
  paper.style.setProperty('--people', String(round.people))
  for (const id of ['lines', 'own', 'trails']) element(id).setAttribute('viewBox', `-0.5 -1 ${round.people} ${ROWS + 1}`)
  startButtons.length = goals.length = 0
  runners.clear()
  element('runners').replaceChildren()
  for (const lane of lanes()) {
    const start = create('button', 'start')
    start.type = 'button'
    start.append(create('span', 'text'), toy(lane))
    start.addEventListener('click', () => trace([lane]))
    startButtons.push(start)
    const goal = create('div', 'goal')
    goal.append(create('span', 'text'))
    goals.push(goal)
  }
  element('starts').replaceChildren(...startButtons)
  element('goals').replaceChildren(...goals)
  element('gaps').replaceChildren(...lanes().slice(1).map((lane) => gapButton(lane - 1)))
  // 終わっている人は、着いた所に置く
  for (const lane of round.done) place(runnerOf(lane), pathFrom(round, lane).at(-1)!)
  render()
}

function gapButton(gap: number): HTMLButtonElement {
  const created = create('button', 'gap')
  created.type = 'button'
  created.setAttribute('aria-label', `左から${gap + 1}本目と${gap + 2}本目の間に、線を足す`)
  created.addEventListener('click', (event) => {
    if (started()) return
    const { top, height } = created.getBoundingClientRect()
    // キーボードで押したときは位置がないので、どこかに足す
    const at = event.detail === 0 ? Math.random() : (event.clientY - top) / height
    const bars = toggleBar(round.bars, gap, at * (ROWS + 1) - 1)
    if (!bars) return
    sound(bars.length > round.bars.length ? 'add' : 'remove')
    round.bars = bars
    saveRound()
    render()
  })
  return created
}

function runnerOf(lane: number): HTMLElement {
  const runner = runners.get(lane) ?? toy(lane)
  if (!runners.has(lane)) element('runners').append(runner)
  runners.set(lane, runner)
  return runner
}

const arrivedAt = (slot: number) => round.done.find((lane) => pathFrom(round, lane).at(-1)!.x === slot)

/** 紙に書いてある物を、今の様子に合わせる。たどっている線は drawRuns で描く。 */
function render() {
  const over = finished()
  element('people').textContent = `${round.people}人`
  // disabled にすると焦点が外れてしまうので、押しても何も起きないことだけを伝える
  element('fewer').setAttribute('aria-disabled', String(round.people === MIN_PEOPLE))
  element('more').setAttribute('aria-disabled', String(round.people === MAX_PEOPLE))

  paper.classList.toggle('started', started())
  paper.classList.toggle('over', over)
  const bars = round.bars.filter((bar) => !bar.own && (over || !isHidden(bar)))
  element('lines').innerHTML = [...lanes().map((lane) => `M${lane} -1V${ROWS}`), ...bars.map(barPath)].map((d) => line(d)).join('')
  element('own').innerHTML = round.bars.filter(({ own }) => own).map((bar) => line(barPath(bar))).join('')
  // 線を足せることは、足すか、たどり始めるまで伝える
  element('cover').textContent = started() || round.bars.some(({ own }) => own) ? '' : '間を押すと線が増える'

  for (const [lane, start] of startButtons.entries()) {
    showVertical(start.querySelector('.text')!, setup.names[lane])
    start.setAttribute('aria-label', `${nameOf(lane)}の線をたどる`)
    start.setAttribute('aria-disabled', String(!isWaiting(lane)))
  }
  paper.classList.toggle('named', setup.names.slice(0, round.people).some(Boolean))
  for (const [slot, goal] of goals.entries()) {
    const lane = arrivedAt(slot)
    showVertical(goal.querySelector('.text')!, resultText(setup, round.order[slot]))
    goal.classList.toggle('arrived', lane !== undefined)
    goal.style.setProperty('--color', lane === undefined ? '' : TOYS[lane].color)
  }

  const message = element('message')
  const last = round.done.at(-1)
  message.hidden = over
  message.textContent = last === undefined ? (started() ? '' : '上から1つ選ぶ') : `${nameOf(last)} → ${resultText(setup, resultOf(round, last))}`
  element('summary').hidden = !over
  element('summary').replaceChildren(
    ...(over ? lanes() : []).map((lane) => {
      const row = create('li')
      row.append(toy(lane), create('span', setup.names[lane] ? 'who' : 'spoken', nameOf(lane)), create('span', 'arrow', '→'), create('b', '', resultText(setup, resultOf(round, lane))))
      return row
    }),
  )
  const left = lanes().filter(isWaiting).length
  allButton.hidden = left === 0
  allButton.textContent = left === round.people ? 'みんなでたどる' : '残りもたどる'
  againButton.hidden = !started()
  againButton.setAttribute('aria-disabled', String(runs.length > 0))
  drawTrails()
}

function drawTrails(now = performance.now()) {
  element('trails').innerHTML =
    round.done.map((lane) => trail(pathFrom(round, lane), TOYS[lane].color)).join('') +
    runs.map((run) => trail(pathUntil(run.points, (now - run.startedAt) / ROW_MS), TOYS[run.lane].color)).join('')
}

// ---- たどる ----

const calm = window.matchMedia('(prefers-reduced-motion: reduce)')

function trace(chosen: readonly number[]) {
  const waiting = chosen.filter(isWaiting)
  if (waiting.length === 0) return
  const resting = runs.length === 0
  for (const lane of waiting) {
    const points = pathFrom(round, lane)
    // 動きを減らす設定の端末では、すぐに結果を出す
    const startedAt = calm.matches ? -Infinity : performance.now()
    runs.push({ lane, points, length: pathLength(points), startedAt, crossed: 0 })
    place(runnerOf(lane), points[0])
  }
  render()
  if (resting) requestAnimationFrame(step)
}

function step() {
  const now = performance.now()
  const arrived: Run[] = []
  for (const run of runs) {
    const gone = (now - run.startedAt) / ROW_MS
    const passed = pathUntil(run.points, gone)
    place(runnerOf(run.lane), passed.at(-1)!)
    // 道の点は、はじめの1つのあと、横線ごとに2つずつある
    const crossed = Math.floor((passed.length - 1) / 2)
    if (crossed > run.crossed && now - lastCross >= CROSS_SOUND_MS) {
      sound('cross')
      lastCross = now
    }
    run.crossed = crossed
    if (gone >= run.length) arrived.push(run)
  }
  if (arrived.length > 0) {
    runs = runs.filter((run) => !arrived.includes(run))
    round.done.push(...arrived.map(({ lane }) => lane))
    saveRound()
    sound(arrived.some(({ lane }) => isHit(resultText(setup, resultOf(round, lane)))) ? 'hit' : 'arrive')
    render()
  } else drawTrails(now)
  if (runs.length > 0) requestAnimationFrame(step)
}

function restart(people = round.people) {
  runs = []
  round = createRound(people)
  saveRound()
  build()
}

allButton.addEventListener('click', () => trace(lanes()))
againButton.addEventListener('click', () => {
  if (runs.length > 0) return
  restart()
  // 押したボタンが消えるので、キーボードで続けられるように、次のボタンへ焦点を移す
  allButton.focus({ preventScroll: true })
})
for (const [id, change] of [['fewer', -1], ['more', 1]] as const) {
  element(id).addEventListener('click', () => {
    const people = clampPeople(round.people + change)
    if (people === round.people) return
    setup.people = people
    saveSetup()
    restart(people)
  })
}

// ---- 名前と結果 ----

function field(list: string[], index: number, name: string, placeholder: string): HTMLInputElement {
  const input = create('input')
  input.type = 'text'
  input.maxLength = MAX_LENGTH
  input.value = list[index]
  input.placeholder = placeholder
  input.setAttribute('aria-label', name)
  input.addEventListener('input', () => {
    list[index] = input.value.trim()
    saveSetup()
    render()
  })
  return input
}

function renderFields() {
  element('names').replaceChildren(
    ...lanes().map((lane) => {
      const row = create('label')
      row.append(toy(lane), field(setup.names, lane, `${TOYS[lane].name}の名前`, TOYS[lane].name))
      return row
    }),
  )
  element('results').replaceChildren(...lanes().map((index) => field(setup.results, index, `結果${index + 1}`, defaultResult(setup.kind, index))))
  for (const kind of kindButtons) kind.setAttribute('aria-pressed', String(kind.dataset.kind === setup.kind))
}

const kindButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-kind]')]
for (const kind of kindButtons) {
  kind.addEventListener('click', () => {
    setup.kind = kind.dataset.kind as Kind
    setup.results.fill('')
    saveSetup()
    renderFields()
    render()
  })
}

setUpHelp()
setUpDialog(element<HTMLButtonElement>('edit-button'), element<HTMLDialogElement>('edit'), { onOpen: renderFields })
build()
