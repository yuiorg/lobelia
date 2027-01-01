import { setUpHelp } from '../../src/help.ts'
import { setUpEnding } from '../../src/ending.ts'
import { loadRecords, rankOfLast, recordPlay } from '../../src/records.ts'
import { setUpRecords } from '../../src/recordsView.ts'
import { fillIcons, showSound } from '../../src/signs.ts'
import acorn from '../../src/site/acorn.svg'
import button from '../../src/site/button.svg'
import eraser from '../../src/site/eraser.svg'
import marble from '../../src/site/marble.svg'
import star from '../../src/site/star.svg'
import { unlockSound } from '../../src/sound.ts'
import { load, save } from '../../src/storage.ts'
import { LANES, LOOK_MS, ROWS, VISIBLE, createGame, endOf, isHidden, isHit, missesAt, parseGame, pathFrom, pathLength, pathUntil } from './kuji.ts'
import type { Bar, Point } from './kuji.ts'
import { playSound } from './sound.ts'
import type { Sound } from './sound.ts'

fillIcons()

const element = <T extends Element = HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!
const paper = element('paper')
const goButton = element<HTMLButtonElement>('go')
const soundButton = element<HTMLButtonElement>('sound')

/** 一覧の引き出しに転がっている物を、縦線の上に1つずつ置く。色は、たどる線の色。 */
const TOYS = [
  { name: 'ビー玉', image: marble, color: '#ee7b22' },
  { name: 'どんぐり', image: acorn, color: '#4f8a3a' },
  { name: 'ボタン', image: button, color: '#7a4fa3' },
  { name: '星', image: star, color: '#d9a400' },
  { name: '消しゴム', image: eraser, color: '#2f6fc4' },
]

/** たどる速さ。図の縦1段を進む時間（ミリ秒）。 */
const ROW_MS = 130
/** 当たってから、次のくじが出るまでの時間（ミリ秒）。 */
const NEXT_MS = 1400
/** 「よく見て！」と出してから、線を見せるまでの時間（ミリ秒）。 */
const CUE_MS = 900
/** はずれてから、全部の線を見せて、結果を出すまでの時間（ミリ秒）。すぐにやり直せるように、短くする。 */
const OVER_MS = 1200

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

// 線を見くらべられるように、結果は紙に重ねずに、下に出す
const ending = setUpEnding(element('panel'), { sound: () => soundOn, stage: paper })

// ---- ゲーム ----

const GAME_KEY = 'amidakuji-game'
const BOOK = { key: 'amidakuji-records' }
const countView = { speak: (score: number) => `${score}回`, format: (score: number) => `${score}回` }
// 名前を書けたころの保存が残っていたら、もう使わないので空にする
for (const key of ['amidakuji-setup', 'amidakuji-round']) if (load(key)) save(key, '')

let game = parseGame(load(GAME_KEY)) ?? createGame()
// 開き直して同じくじを何度も見られないように、選ぶ前なら新しいくじにする
if (game.phase === 'choosing') game = createGame(game.streak)
const saveGame = () => save(GAME_KEY, JSON.stringify(game))

/** 選ぶ前に線を見せる流れの、今どこか。waiting は、ボタンを押すのを待っている。 */
let look: 'waiting' | 'cue' | 'looking' | 'done' = 'waiting'
/** たどり終えて、隠れていた線も見せているか。 */
let arrived = game.phase === 'over'
/** はずれた回が、最高記録の何番目に入ったか。開き直したときは null。 */
let rank: number | null = null

/** 着いた結果を決める。はずれなら終わりにして記録し、当たりなら、次のくじを返す。 */
function settle() {
  const { kuji, picked, streak } = game
  if (isHit(kuji, picked!)) return createGame(streak + 1)
  game = { ...game, phase: 'over' }
  rank = recordPlay(BOOK, streak).rank
  return null
}

// たどっている途中で閉じたときは、着いたことにして続ける
if (game.phase === 'moving') {
  game = settle() ?? game
  arrived = game.phase === 'over'
  saveGame()
}

// ---- 画面 ----

const lanes = Array.from({ length: LANES }, (_, lane) => lane)

function toy(lane: number): HTMLElement {
  const { image, color } = TOYS[lane]
  const created = document.createElement('span')
  created.className = 'toy'
  created.style.setProperty('--color', color)
  const img = document.createElement('img')
  img.src = image
  img.alt = ''
  created.append(img)
  return created
}

const startButtons = lanes.map((lane) => {
  const created = document.createElement('button')
  created.type = 'button'
  created.className = 'start'
  created.setAttribute('aria-label', TOYS[lane].name)
  created.append(toy(lane))
  created.addEventListener('click', () => pick(lane))
  return created
})
element('starts').replaceChildren(...startButtons)
const goals = lanes.map(() => document.createElement('div'))
element('goals').replaceChildren(...goals)
for (const id of ['lines', 'trail']) element(id).setAttribute('viewBox', `-0.5 -1 ${LANES} ${ROWS + 1}`)

const canPick = () => game.phase === 'choosing' && look === 'done' && !arrived

element('cover').style.setProperty('--cover', `${((VISIBLE + 0.5) / (ROWS + 1)) * 100}%`)

const line = (d: string, color = '') => `<path d="${d}"${color && ` stroke="${color}"`} />`
const barPath = ({ gap, row, tilt: [left, right] }: Bar) => `M${gap} ${row + left}L${gap + 1} ${row + right}`

/** たどった線と、その先のおもちゃ。 */
function drawTrail(points: readonly Point[]) {
  const runner = element('runner').firstElementChild as HTMLElement
  const { x, y } = points.at(-1)!
  runner.style.left = `${((x + 0.5) / LANES) * 100}%`
  runner.style.top = `${((y + 1) / (ROWS + 1)) * 100}%`
  element('trail').innerHTML = line(`M${points.map(({ x, y }) => `${x} ${y}`).join('L')}`, TOYS[game.picked!].color)
}

function messageNow(): string {
  const { kuji, streak, picked, phase } = game
  if (phase === 'over') return 'はずれ…'
  if (arrived && picked !== null && isHit(kuji, picked)) return 'あたり！'
  if (phase === 'moving') return ''
  if (look === 'done') return '上から1つ選ぶ'
  if (look === 'waiting') return '線が見えるのは一瞬だけ'
  return streak > 0 && missesAt(streak) > missesAt(streak - 1) ? 'はずれが増えた！ よく見て！' : 'よく見て！'
}

function render() {
  const { kuji, streak, picked, phase } = game
  const hit = arrived && phase !== 'over'
  element('streak').querySelector('b')!.textContent = String(hit ? streak + 1 : streak)
  const looking = look === 'looking'
  paper.classList.toggle('arrived', arrived)
  paper.classList.toggle('looking', looking)
  // 隠れている線は、見せるときのほかは、ページのどこにも置かない
  const bars = kuji.bars.filter((bar) => arrived || looking || !isHidden(bar))
  element('lines').innerHTML = [...lanes.map((lane) => `M${lane} -1V${ROWS}`), ...bars.map(barPath)].map((d) => line(d)).join('')
  for (const [lane, start] of startButtons.entries()) {
    // disabled にすると焦点が外れてしまうので、押しても何も起きないことだけを伝える
    start.setAttribute('aria-disabled', String(!canPick()))
    start.classList.toggle('picked', lane === picked)
  }
  for (const [slot, goal] of goals.entries()) {
    goal.textContent = kuji.hits[slot] ? 'あたり' : 'はずれ'
    goal.className = 'goal'
    goal.classList.toggle('hit', kuji.hits[slot])
    goal.classList.toggle('chosen', arrived && slot === endOf(kuji, picked!))
  }
  element('runner').replaceChildren(...(picked === null ? [] : [toy(picked)]))
  if (picked === null) element('trail').innerHTML = ''
  else drawTrail(arrived ? pathFrom(kuji, picked) : pathFrom(kuji, picked).slice(0, 1))
  element('message').textContent = messageNow()
  goButton.hidden = phase !== 'choosing' || look !== 'waiting'
}

function outcome() {
  const records = loadRecords(BOOK)
  return { label: '連続あたり', score: game.streak, heading: '最高記録', records, rank: rank ?? rankOfLast(records), ...countView }
}

// ---- 一瞬だけ見せる ----

/** 声をかけてから、隠れた線を LOOK_MS だけ見せ、隠してから選べるようにする。 */
function showLines() {
  const steps = [['cue', CUE_MS], ['looking', LOOK_MS], ['done', 0]] as const
  const go = (index: number) => {
    const [now, ms] = steps[index]
    look = now
    render()
    if (now !== 'done') setTimeout(() => go(index + 1), ms)
  }
  go(0)
}

// ---- たどる ----

const calm = window.matchMedia('(prefers-reduced-motion: reduce)')

function pick(lane: number) {
  if (!canPick()) return
  // たどっている間に閉じても、選び直せないようにする
  game = { ...game, picked: lane, phase: 'moving' }
  saveGame()
  render()
  const points = pathFrom(game.kuji, lane)
  const length = pathLength(points)
  // 動きを減らす設定の端末では、すぐに結果を出す
  const startedAt = calm.matches ? -Infinity : performance.now()
  let crossed = 0
  const step = () => {
    const gone = (performance.now() - startedAt) / ROW_MS
    if (gone >= length) return arrive()
    const passed = pathUntil(points, gone)
    drawTrail(passed)
    // 道の点は、はじめの1つのあと、横線ごとに2つずつある
    const now = Math.floor((passed.length - 1) / 2)
    if (now > crossed) sound('cross')
    crossed = now
    requestAnimationFrame(step)
  }
  requestAnimationFrame(step)
}

function arrive() {
  arrived = true
  const next = settle()
  save(GAME_KEY, JSON.stringify(next ?? game))
  render()
  sound(next ? 'hit' : 'miss')
  if (!next) return ending.start(OVER_MS, outcome())
  setTimeout(() => {
    game = next
    arrived = false
    showLines()
  }, NEXT_MS)
}

function begin() {
  showLines()
  // 押したボタンが消えるので、キーボードで続けられるように、縦線の上へ焦点を移す
  startButtons[0].focus({ preventScroll: true })
}
goButton.addEventListener('click', begin)
element('again').addEventListener('click', () => {
  ending.close()
  game = createGame()
  arrived = false
  rank = null
  saveGame()
  begin()
})

setUpHelp()
setUpRecords(() => [{ book: BOOK }], countView)
render()
if (game.phase === 'over') ending.show(outcome())
