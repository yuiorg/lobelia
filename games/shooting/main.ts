import { parseBest } from '../../src/best.ts'
import { loadRecords, recordPlay } from '../../src/records.ts'
import type { RecordBook } from '../../src/records.ts'
import { showRecords } from '../../src/recordsView.ts'
import { unlockSound } from '../../src/sound.ts'
import { load, save } from '../../src/storage.ts'
import { DIFFICULTIES, bestKey } from './difficulty.ts'
import type { Difficulty } from './difficulty.ts'
import { draw } from './draw.ts'
import type { Message } from './draw.ts'
import { addEffects, advanceEffects, createEffects } from './effects.ts'
import { BOSS_ENTER_SECONDS } from './enemies.ts'
import { FIELD, STEP } from './field.ts'
import { BONUS_PER_LIFE, createGame, movePlayer, placePlayer, step, useBomb } from './game.ts'
import type { GameEvent } from './game.ts'
import { keyMove } from './player.ts'
import { playSound, soundsFor } from './sound.ts'
import { STAGES } from './stages.ts'
import { setUpHelp } from '../../src/help.ts'
import { icon } from '../../src/icons.ts'
import type { Icon } from '../../src/icons.ts'
import { fillIcons, showButton, showSound } from '../../src/signs.ts'

fillIcons()

const canvas = document.querySelector<HTMLCanvasElement>('#game')!
const context = canvas.getContext('2d')!
const choices = document.querySelector('fieldset')!
const pauseButton = document.querySelector<HTMLButtonElement>('#pause')!
const guide = document.querySelector<HTMLElement>('#guide')!
const guideText = guide.querySelector('span')!
const soundButton = document.querySelector<HTMLButtonElement>('#sound')!

const SOUND_KEY = 'shooting-sound'
const DIFFICULTY_KEY = 'shooting-difficulty'

/** ready: 始める操作を待っている、ended: ゲームオーバーか全面クリアの画面 */
type State = 'ready' | 'playing' | 'paused' | 'ended'
let state: State = 'ready'

const saved = load(DIFFICULTY_KEY)
let difficulty: Difficulty = saved && Object.hasOwn(DIFFICULTIES, saved) ? (saved as Difficulty) : 'normal'
let game = createGame(difficulty)
let best = parseBest(load(bestKey(difficulty)))
/** 今のゲームで最高得点を更新したか。 */
let isNewBest = false
/** 今のゲームを始めたときの最高得点。 */
let bestBefore = best
/** 終わった回が、最高記録の何番目か。 */
let rank: number | undefined
let effects = createEffects()
/** 終わってからの秒数。 */
let endedFor = 0
/** 星が流れた秒数。 */
let sky = 0
/** 画面の説明を、指とマウスのどちら向けにするか。最後に使ったほうに合わせる。 */
let usesTouch = window.matchMedia('(pointer: coarse)').matches

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

let soundOn = load(SOUND_KEY) !== 'off'

showSound(soundButton, soundOn)

soundButton.addEventListener('click', (event) => {
  soundOn = !soundOn
  showSound(soundButton, soundOn)
  if (soundOn) unlockSound()
  save(SOUND_KEY, soundOn ? 'on' : 'off')
  // マウスや指で押したあとは選択を外し、スペースキーをゲームの操作に戻す。キーで押したときは detail が 0 になる
  if (event.detail > 0) soundButton.blur()
})

// 指では、触れたときではなく離したときに、音を鳴らしてよい操作とみなされる
for (const type of ['keydown', 'pointerdown', 'pointerup']) {
  // 音がオフの間は、スマホで流している音楽などを止めないように、何もしない
  window.addEventListener(type, () => soundOn && unlockSound(), true)
}

function setState(next: State) {
  state = next
  const inGame = state === 'playing' || state === 'paused'
  choices.disabled = inGame
  pauseButton.disabled = !inGame
  showButton(pauseButton, icon(state === 'paused' ? 'play' : 'pause'), state === 'paused' ? '再開' : '一時停止')
  document.documentElement.classList.toggle('playing', state === 'playing')
  // 使えなくした部品に焦点が残ると、キー操作が届かないブラウザがある
  if (document.activeElement?.matches(':disabled')) (document.activeElement as HTMLElement).blur()
}

function reset() {
  game = createGame(difficulty)
  effects = createEffects()
  // 保存できないブラウザでも、開いている間の最高得点は残す
  best = Math.max(best, parseBest(load(bestKey(difficulty))))
  isNewBest = false
  bestBefore = best
  rank = undefined
  setState('ready')
}

/** 起きたことに、音と演出を付ける。 */
function react(events: readonly GameEvent[]) {
  if (events.length === 0) return
  if (soundOn) soundsFor(events).forEach(playSound)
  // 動きを減らす設定の人には、飛び散る演出を出さない
  if (!reducedMotion.matches) for (const event of events) addEffects(effects, event, Math.random)
  updateBest()
  if (game.phase === 'over' || game.phase === 'completed') {
    endedFor = 0
    rank = recordPlay(recordBook(), { score: game.score, joker: false }).rank
    setState('ended')
  }
}

const recordsElement = document.querySelector<HTMLElement>('#records')!
const recordBook = (): RecordBook => ({ key: `shooting-records-${difficulty}`, oldBest: bestBefore })

/** 始める前と、結果が出ている間だけ、記録を画面に重ねる。毎回の描画で呼ばれるので、変わるときだけ読み直す。 */
let shownRecords = ''
function updateRecords() {
  recordsElement.hidden = state !== 'ready' && (state !== 'ended' || endedFor < resultDelay())
  const now = recordsElement.hidden ? '' : `${state} ${difficulty}`
  if (now === shownRecords) return
  shownRecords = now
  if (now) showRecords(recordsElement, loadRecords(recordBook()), { speak: (score) => `${score}点`, rank })
}

function updateBest() {
  if (game.score <= best) return
  best = game.score
  isNewBest = true
  // 途中で閉じても残るように、更新するたびに保存する。別のタブで出した、より高い得点は消さない
  const key = bestKey(difficulty)
  if (best > parseBest(load(key))) save(key, String(best))
}

/** 終わった直後の操作で、結果の画面を飛ばさないようにする秒数。 */
const RESULT_SECONDS = 1
/** 全面クリアのあと、ボスの爆発を見せてから結果を出すまでの秒数。 */
const AFTERGLOW_SECONDS = 1.5

const resultDelay = () => (game.phase === 'completed' ? AFTERGLOW_SECONDS : 0)

/** スペースキー、クリック、タップ。始める、再開する、もう一度遊ぶ。 */
function press() {
  if (state === 'paused') return setState('playing')
  if (state === 'playing' || (state === 'ended' && endedFor < resultDelay() + RESULT_SECONDS)) return
  if (state === 'ended') reset()
  setState('playing')
  if (soundOn) playSound('start')
}

function bomb() {
  if (state === 'playing') react(useBomb(game))
}

function togglePause() {
  if (state === 'playing') setState('paused')
  else if (state === 'paused') setState('playing')
}

function pauseIfPlaying() {
  if (state === 'playing') setState('paused')
}

// 別の画面やタブへ移ったら、見ていない間に進まないように止める
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseIfPlaying()
})
setUpHelp({ onOpen: pauseIfPlaying })
window.addEventListener('blur', () => {
  // キーを押したまま移ると keyup が届かないので、離したことにする
  keys.clear()
  pauseIfPlaying()
})

function choose(input: HTMLInputElement) {
  if (input.value === difficulty) return
  difficulty = input.value as Difficulty
  save(DIFFICULTY_KEY, difficulty)
  best = parseBest(load(bestKey(difficulty)))
  reset()
}
const showDifficulty = () => {
  choices.querySelector<HTMLInputElement>(`[value=${difficulty}]`)!.checked = true
}
showDifficulty()
// 戻る操作で、ブラウザが前の選択を復元したときも、今の難しさに合わせる
window.addEventListener('pageshow', showDifficulty)
choices.addEventListener('change', (event) => choose(event.target as HTMLInputElement))
choices.addEventListener('click', (event) => {
  // 指やマウスで選んだ部品に焦点が残ると、矢印キーで選択が変わってしまう
  if (event.detail > 0) (document.activeElement as HTMLElement | null)?.blur()
})

pauseButton.addEventListener('click', (event) => {
  togglePause()
  if (event.detail > 0) pauseButton.blur()
})

/** 押している矢印キーと Shift キー。 */
const keys = new Set<string>()

window.addEventListener('keydown', (event) => {
  // Alt+← の「戻る」など、ブラウザの操作は妨げない
  if (event.altKey || event.ctrlKey || event.metaKey) return
  if (event.key === 'Shift') return void keys.add('Shift')
  const { target } = event
  // 難しさを選んでいる間は、矢印キーを選ぶ操作に使う
  const isChoosing = target instanceof HTMLInputElement
  if (event.key.startsWith('Arrow')) {
    if (isChoosing) return
    // ページが動かないようにする
    event.preventDefault()
    keys.add(event.key)
    usesTouch = false
  } else if (event.key === ' ') {
    // ボタンの上では、ボタンを押す操作に任せる
    if (target instanceof HTMLButtonElement) return
    event.preventDefault()
    if (event.repeat) return
    usesTouch = false
    if (state === 'playing') bomb()
    else press()
  } else if ((event.key === 'p' || event.key === 'P' || event.key === 'Escape') && !event.repeat) togglePause()
})
window.addEventListener('keyup', (event) => keys.delete(event.key))

function moveByKeys() {
  const dx = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'))
  const dy = Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp'))
  if (dx || dy) movePlayer(game, keyMove(dx, dy, keys.has('Shift'), STEP))
}

// 画面の外へ少しはみ出しても操作が続くように、window で受け取る
window.addEventListener('pointermove', (event) => {
  if (event.pointerType === 'touch' || state !== 'playing') return
  // マウスを動かしていなくても、ページを開いた直後などに届くことがある
  if (event.movementX === 0 && event.movementY === 0) return
  usesTouch = false
  const rect = canvas.getBoundingClientRect()
  placePlayer(game, {
    x: ((event.clientX - rect.left) / rect.width) * FIELD.width,
    y: ((event.clientY - rect.top) / rect.height) * FIELD.height,
  })
})
canvas.addEventListener('pointerdown', (event) => {
  if (event.pointerType === 'touch' || event.button !== 0) return
  usesTouch = false
  if (state === 'playing') bomb()
  else press()
})

/** 指がこの距離（画面の px）より動いたら、タップではなく移動とみなす。 */
const TAP_DISTANCE = 10

/** 機体を動かしている指。2本目以降の指は無視する。 */
let finger: { id: number; startX: number; startY: number; x: number; y: number; tap: boolean; state: State } | null = null

// 機体が指で隠れないように、画面の外の余白でも操作できるようにする
window.addEventListener('pointerdown', (event) => {
  if (event.pointerType !== 'touch' || finger || (event.target as Element).closest('a, button, fieldset, dialog')) return
  usesTouch = true
  const { pointerId: id, clientX: x, clientY: y } = event
  finger = { id, startX: x, startY: y, x, y, tap: true, state }
})
window.addEventListener('pointermove', (event) => {
  if (finger?.id !== event.pointerId) return
  const { clientX: x, clientY: y } = event
  if (Math.hypot(x - finger.startX, y - finger.startY) > TAP_DISTANCE) finger.tap = false
  const scale = FIELD.width / canvas.clientWidth
  if (state === 'playing') movePlayer(game, { x: (x - finger.x) * scale, y: (y - finger.y) * scale })
  finger.x = x
  finger.y = y
})
window.addEventListener('pointerup', (event) => {
  if (finger?.id !== event.pointerId) return
  // 指を置いている間に状態が変わったときは、離しただけで次へ進まないようにする
  if (finger.tap && finger.state === state) press()
  finger = null
})
window.addEventListener('pointercancel', (event) => {
  if (finger?.id === event.pointerId) finger = null
})

// 2本の指で操作している間に、ブラウザが拡大の操作とみなして指を取り上げるのを防ぐ
const keepFingers = (event: Event) => {
  if (state === 'playing' && event.cancelable) event.preventDefault()
}
window.addEventListener('touchmove', keepFingers, { passive: false })
window.addEventListener('gesturestart', keepFingers, { passive: false })

/** 高解像度の画面でもぼやけないように、表示の大きさに合わせて描く。 */
function resize() {
  const scale = window.devicePixelRatio || 1
  canvas.width = Math.round(canvas.clientWidth * scale)
  canvas.height = Math.round(canvas.clientHeight * scale)
}

function message(): Message | null {
  const prompt = (action: Icon): [Icon, Icon] => [usesTouch ? 'tap' : 'click', action]
  const newBest = isNewBest ? best : undefined
  if (state === 'ready') return { sign: 'ship', prompt: prompt('play') }
  if (state === 'paused') return { sign: 'pause', prompt: prompt('play') }
  if (state === 'ended' && endedFor < resultDelay()) return null
  if (game.phase === 'over') return { sign: 'dizzy', score: game.score, newBest, prompt: prompt('retry') }
  if (game.phase === 'completed') {
    const bonus = { lives: game.lives, points: BONUS_PER_LIFE * game.lives }
    return { sign: 'trophy', score: game.score, bonus, newBest, prompt: prompt('retry') }
  }
  if (game.phase === 'cleared') return game.time < AFTERGLOW_SECONDS ? null : { sign: 'check' }
  if (game.boss && game.boss.age < BOSS_ENTER_SECONDS) return { sign: 'skull' }
  return null
}

/** 画面は絵で伝えるので、画面を読み上げる人のために、同じことを文でも持たせる。 */
function describe(): string {
  const { score, stage, lives, bombs, phase } = game
  const now =
    state === 'ready' ? '開始待ち'
    : state === 'paused' ? '一時停止中'
    : phase === 'over' ? 'ゲームオーバー'
    : phase === 'completed' ? '全面クリア'
    : phase === 'cleared' ? '面クリア'
    : 'プレイ中'
  return `シューティングの画面。${now}、${stage + 1} / ${STAGES.length} 面、得点 ${score}、最高 ${best}、残り ${lives}、ボム ${bombs}`
}

/**
 * 指で遊んでいて、指を離している間は時間を止める。
 * 指を置き直す余裕を作る。
 */
const isWaitingForFinger = () => state === 'playing' && game.phase === 'playing' && usesTouch && !finger

/** 目印の円の半径と、機体の中心からの距離（画面の px）。 */
const GUIDE_RADIUS = 28
const GUIDE_DISTANCE = 72

/**
 * 指を置く場所の目印を、いつも機体の真下に出す。
 * 機体が下の端にいるときは、ゲームの画面より下の余白にはみ出すので、canvas ではなく上に重ねて描く。
 */
function showGuide() {
  guide.hidden = !isWaitingForFinger()
  if (guide.hidden) return
  const rect = canvas.getBoundingClientRect()
  const shipX = rect.left + (game.player.x / FIELD.width) * rect.width
  const shipY = rect.top + (game.player.y / FIELD.height) * rect.height
  // 横向きのスマホなどで下に余白がないときだけ、画面の外へ出ないように、横へずらす
  const y = Math.min(shipY + GUIDE_DISTANCE, window.innerHeight - GUIDE_RADIUS - 4)
  const inward = shipX < rect.left + rect.width / 2 ? 1 : -1
  const x = y - shipY < GUIDE_DISTANCE - 15 ? shipX + inward * GUIDE_DISTANCE : shipX
  guide.style.translate = `${x}px ${y}px`

  // 絵は円の下に出し、入らなければ円の横に出す
  const { offsetWidth: width, offsetHeight: height } = guideText
  const gap = GUIDE_RADIUS + 8
  if (y + gap + height < window.innerHeight) {
    const left = Math.min(Math.max(x - width / 2, 8), window.innerWidth - width - 8)
    guideText.style.translate = `${left - x}px ${gap}px`
  } else {
    guideText.style.translate = `${inward > 0 ? gap : -gap - width}px ${-height / 2}px`
  }
}

let previous = performance.now()
/** まだ進めていない秒数。 */
let rest = 0

function frame(now: number) {
  // 端末が重くなったときや戻ってきたときに一気に進まないよう、1回に進める時間を抑える
  let seconds = Math.min(Math.max((now - previous) / 1000, 0), 0.05)
  previous = now
  // 60Hzの画面でのわずかなずれは無視し、1回の描画でちょうど1回ずつ進めて、動きをなめらかにする
  if (Math.abs(seconds - STEP) < 0.002) seconds = STEP
  if (state === 'playing' && !isWaitingForFinger()) {
    rest += seconds
    while (state === 'playing' && rest >= STEP - 1e-9) {
      rest -= STEP
      moveByKeys()
      react(step(game))
    }
  }
  if (state === 'ended') endedFor += seconds
  if (state !== 'paused') {
    if (!reducedMotion.matches) sky += seconds
    advanceEffects(effects, seconds)
  }
  draw(context, { game, best, effects, sky, still: reducedMotion.matches, message: message() })
  const description = describe()
  if (canvas.getAttribute('aria-label') !== description) canvas.setAttribute('aria-label', description)
  showGuide()
  updateRecords()
  requestAnimationFrame(frame)
}

setState('ready')
new ResizeObserver(resize).observe(canvas)
resize()
requestAnimationFrame(frame)
