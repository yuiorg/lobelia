import { setUpChosen } from '../../src/chosen.ts'
import { dateKey, dateName } from '../../src/date.ts'
import { setUpDialog } from '../../src/dialog.ts'
import { setUpHelp } from '../../src/help.ts'
import { fillIcons, showSound } from '../../src/signs.ts'
import { unlockSound } from '../../src/sound.ts'
import { load, save } from '../../src/storage.ts'
import { addDrawn, fortuneOf, parseDrawn, recentDates } from './draw.ts'
import type { Fortune } from './draw.ts'
import { COLORS, GAMES, RANKS } from './fortunes.ts'
import { playSound } from './sound.ts'
import type { Sound } from './sound.ts'

fillIcons()

const element = <T extends HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!
const stage = element('stage')
const box = element('box')
const slip = element('slip')
const drawButton = element<HTMLButtonElement>('draw')
const soundButton = element<HTMLButtonElement>('sound')

/** 筒を振って、棒が出るまでの時間（ミリ秒）。style.css の動きと合わせる。 */
const SHAKE_MS = 1200
/** 日付が変わったかを確かめる間隔（ミリ秒）。 */
const CHECK_MS = 10_000

// ---- 音 ----

const SOUND_KEY = 'omikuji-sound'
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

// ---- 結果 ----

const DRAWN_KEY = 'omikuji-drawn'
const SEED_KEY = 'omikuji-seed'

/** 人によって結果が変わるように、端末ごとに決める。保存できないブラウザでは、開き直しても変わらないように空にする。 */
function loadSeed(): string {
  if (!load(SEED_KEY)) save(SEED_KEY, String(Math.random()))
  return load(SEED_KEY) ?? ''
}
const seed = loadSeed()

let drawn: readonly Fortune[] = parseDrawn(load(DRAWN_KEY))
const drawnOn = (day: string) => drawn.find(({ date }) => date === day)

/** 今日の分を引く。もう引いていれば、同じ結果を返す。 */
function drawToday(now: Date): Fortune {
  const today = dateKey(now)
  // 別のタブで引いた分を消さないように、読み直してから足す
  const saved = parseDrawn(load(DRAWN_KEY))
  drawn = addDrawn(saved.length > 0 ? saved : drawn, fortuneOf(today, seed), recentDates(now))
  save(DRAWN_KEY, JSON.stringify(drawn))
  return drawnOn(today)!
}

// ---- 画面 ----

/** それぞれのゲームのアイコン。 */
const ICONS = import.meta.glob<string>('../*/icon.svg', { eager: true, query: '?url', import: 'default' })

/** 画面が今どの日の分か。 */
let day = ''
let shaking = false

function showBox() {
  slip.hidden = true
  box.hidden = false
  drawButton.hidden = false
  element('message').textContent = ''
}

function showSlip({ date, rank, message, color, number, game }: Fortune) {
  // 引き直しても同じ結果なので、次の日まで引くボタンは出さない
  box.hidden = true
  drawButton.hidden = true
  slip.hidden = false
  slip.dataset.rank = rank
  element('date').textContent = dateName(date)
  element('rank').textContent = rank
  element('words').textContent = message
  element('color').textContent = color
  element('swatch').style.background = COLORS[color] ?? 'none'
  element('number').textContent = String(number)
  // 引いたあとで一覧から消えたゲームは出さない
  element('game-row').hidden = !(game in GAMES)
  const link = element<HTMLAnchorElement>('game')
  link.href = `../${game}/index.html`
  element('game-name').textContent = GAMES[game] ?? ''
  element<HTMLImageElement>('game-icon').src = ICONS[`../${game}/icon.svg`] ?? ''
  element('message').textContent = `${dateName(date)}の運勢は、${rank}。${message}`
}

/** 開いたときと日付が変わったときに、その日の画面にする。今日の分を引いてあれば、その結果を出す。 */
function syncDay() {
  const today = dateKey(new Date())
  if (shaking || today === day) return
  day = today
  slip.classList.remove('opening')
  const fortune = drawnOn(day)
  if (fortune) showSlip(fortune)
  else showBox()
}

function draw() {
  if (shaking) return
  shaking = true
  const now = new Date()
  day = dateKey(now)
  // 振っている間に閉じても、引いたことにする
  const fortune = drawToday(now)
  showBox()
  box.classList.add('shaking')
  // disabled にすると焦点が外れてしまうので、押しても何も起きないことだけを伝える
  drawButton.setAttribute('aria-disabled', 'true')
  sound('shake')
  setTimeout(() => {
    shaking = false
    box.classList.remove('shaking')
    drawButton.removeAttribute('aria-disabled')
    slip.classList.add('opening')
    showSlip(fortune)
    // ボタンが消えるので、キーボードで続けて読めるように、紙へ焦点を移す
    slip.focus({ preventScroll: true })
    sound(fortune.rank === RANKS[0].name ? 'best' : 'open')
    syncDay()
  }, SHAKE_MS)
}

drawButton.addEventListener('click', draw)
stage.addEventListener('click', () => !box.hidden && draw())

// ---- 3日分の結果 ----

const text = (tag: string, content: string, className = '') => {
  const created = document.createElement(tag)
  created.textContent = content
  created.className = className
  return created
}

function renderDays() {
  drawn = parseDrawn(load(DRAWN_KEY) ?? JSON.stringify(drawn))
  element('days').replaceChildren(
    ...recentDates(new Date()).map((date, ago) => {
      // 振っている間は、先に結果が見えないようにする
      const fortune = ago === 0 && shaking ? undefined : drawnOn(date)
      const row = document.createElement('li')
      row.append(text('b', dateName(date)), text('strong', fortune?.rank ?? '－'), text('p', fortune?.message ?? '引いていません', 'words'))
      row.classList.toggle('none', !fortune)
      return row
    }),
  )
}

setUpChosen([element<HTMLAnchorElement>('game')])
setUpHelp()
setUpDialog(element<HTMLButtonElement>('records-button'), element<HTMLDialogElement>('records'), { onOpen: renderDays })
syncDay()
setInterval(syncDay, CHECK_MS)
document.addEventListener('visibilitychange', () => !document.hidden && syncDay())
