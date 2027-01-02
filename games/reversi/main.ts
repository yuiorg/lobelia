import { setUpEnding } from '../../src/ending.ts'
import type { Outcome } from '../../src/ending.ts'
import { loadRecords, recordPlay } from '../../src/records.ts'
import type { RecordBook } from '../../src/records.ts'
import { randomAt, randomSeed } from '../../src/random.ts'
import { setUpRecords, undosPicture } from '../../src/recordsView.ts'
import { unlockSound } from '../../src/sound.ts'
import { load, save } from '../../src/storage.ts'
import { chooseMove } from './ai.ts'
import type { Level } from './ai.ts'
import { createGame, play, undo } from './game.ts'
import type { Game } from './game.ts'
import { BLACK, CELLS, SIZE, WHITE, canPlace, count } from './rules.ts'
import type { Color } from './rules.ts'
import { LEVELS, describeRecord, formatMatch, formatRecord, markRecord, parseMatch, parseRecord } from './saved.ts'
import type { Match } from './saved.ts'
import { TURN_MS, playSound } from './sound.ts'
import type { SoundEvent } from './sound.ts'
import { setUpHelp } from '../../src/help.ts'
import { icon } from '../../src/icons.ts'
import { fillIcons, showSign, showSound } from '../../src/signs.ts'

fillIcons()

const element = <T extends HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!
const boardElement = element('board')
const mineText = element('mine')
const theirsText = element('theirs')
const undosText = element('undos')
const messageText = element('message')
const recordText = element('record')
const soundButton = element<HTMLButtonElement>('sound')
const undoButton = element<HTMLButtonElement>('undo')
const newButton = element<HTMLButtonElement>('new')
const pass = element('pass')
const panel = element('panel')
const panelTitle = element('panel-title')
const chooser = element('chooser')

/** 前の石が裏返り終わってから、相手が置くまでの時間（ミリ秒）。パスのときは、知らせを読めるように長くする。 */
const REPLY_MS = 800
const PASS_MS = 2600
/** 石が裏返り終わってから、盤面の上にパスの知らせを出す。 */
const PASS_SHOW_MS = 500
/** 最後の石が裏返り、多いほうの石が跳ねるのを見せてから、結果を出すまでの時間（ミリ秒）。 */
const LOOK_MS = 2200
/** 相手の1手に使う乱数の数より大きくする。 */
const REPLY_DRAWS = 100

const LEVEL_NAMES: Record<Level, string> = { easy: 'やさしい', normal: 'ふつう', hard: 'つよい' }

const SOUND_KEY = 'reversi-sound'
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

const ending = setUpEnding(panel, { sound: () => soundOn })

const MATCH_KEY = 'reversi-match'
const recordKey = (level: Level) => `reversi-record-${level}`

const saved = parseMatch(load(MATCH_KEY))
let match: Match = saved ?? { level: 'normal', color: BLACK, game: createGame(), undos: 0, seed: randomSeed() }

/** 保存が禁止されているブラウザでも、開いている間は成績を残す。 */
const records = new Map<Level, string>()
const recordOf = (level: Level) => parseRecord(load(recordKey(level)) ?? records.get(level) ?? null)

const cells = CELLS.map((cell) => {
  const button = document.createElement('button')
  button.type = 'button'
  button.innerHTML = '<span class="disc"></span>'
  button.addEventListener('click', () => {
    if (match.game.turn === match.color) put(cell)
  })
  button.style.setProperty('--order', String((cell % SIZE) + Math.floor(cell / SIZE)))
  button.addEventListener('focus', () => focusable(cell))
  return button
})
boardElement.append(...cells)

/** Tabキーで止まるマスを1つだけにし、盤面の中は矢印キーで動く。 */
function focusable(target: number) {
  cells.forEach((button, cell) => (button.tabIndex = cell === target ? 0 : -1))
}
focusable(19)

const ARROWS: Partial<Record<string, [number, number]>> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
}

boardElement.addEventListener('keydown', (event) => {
  // Alt+← の「戻る」など、ブラウザの操作は妨げない
  if (event.altKey || event.ctrlKey || event.metaKey) return
  const arrow = ARROWS[event.key]
  if (!arrow) return
  event.preventDefault()
  const cell = cells.indexOf(event.target as HTMLButtonElement)
  const x = (cell % SIZE) + arrow[0]
  const y = Math.floor(cell / SIZE) + arrow[1]
  if (x >= 0 && x < SIZE && y >= 0 && y < SIZE) cells[y * SIZE + x].focus()
})

function render() {
  const { level, color, game, undos } = match
  const { board, turn, moves } = game
  const last = moves.at(-1)
  const myTurn = turn === color
  cells.forEach((button, cell) => {
    const disc = board[cell]
    const allowed = myTurn && canPlace(board, color, cell)
    button.dataset.disc = disc === 0 ? '' : disc === BLACK ? 'black' : 'white'
    button.classList.toggle('last', cell === last)
    button.setAttribute('aria-disabled', String(!allowed))
    const content = disc !== 0 ? (disc === BLACK ? '黒' : '白') : allowed ? '空き、置けます' : '空き'
    const note = cell === last ? '、最後に置いた石' : ''
    button.setAttribute('aria-label', `${Math.floor(cell / SIZE) + 1}行${(cell % SIZE) + 1}列 ${content}${note}`)
  })
  for (const [text, side] of [
    [mineText, color],
    [theirsText, -color as Color],
  ] as const) {
    text.dataset.disc = side === BLACK ? 'black' : 'white'
    text.classList.toggle('turn', turn === side)
    text.querySelector('b')!.textContent = String(count(board, side))
  }
  showSign(undosText, undosPicture(undos), `戻した回数 ${undos}`)
  showSign(messageText, pictureOfTurn(match), describeTurn(match))
  messageText.classList.toggle('passed', game.passed)
  showRecord(recordText, level)
  undoButton.disabled = !turn || !chooser.hidden || !undo(game, color)
}

/** ある強さの相手との成績。○が勝ち、×が負け、△が引き分け。 */
function showRecord(target: HTMLElement, level: Level) {
  const record = recordOf(level)
  const text = describeRecord(record)
  const marks = text === '' ? '' : `<span>${markRecord(record)}</span>`
  showSign(target, LEVEL_NAMES[level] + marks, `${LEVEL_NAMES[level]} ${text}`.trim())
}

/** 石の差を記録にする。勝った対局だけが最高記録に載る。 */
const recordBook = (level: Level): RecordBook => ({ key: `reversi-records-${level}` })
const differenceView = {
  undos: true,
  speak: (difference: number) =>
    difference === 0 ? '引き分け' : `${Math.abs(difference)}個差で${difference > 0 ? '勝ち' : '負け'}`,
  format: (difference: number) => (difference === 0 ? '△ 0' : difference > 0 ? `○ +${difference}` : `× −${-difference}`),
}

/** 今の番の人と、その人がすること。パスのときは、記号では伝わりにくいので言葉で見せる。 */
function pictureOfTurn(match: Match): string {
  const { color, game: { turn, passed, board } } = match
  if (!turn) return resultOf(color, board).picture
  if (passed) return describeTurn(match)
  return turn === color ? icon('person') + icon('tap') : icon('robot') + icon('dots')
}

function describeTurn({ color, game: { turn, passed, board } }: Match): string {
  if (!turn) return `${resultOf(color, board).title} ${count(board, color)}対${count(board, -color as Color)}`
  if (turn === color) return passed ? '相手はパス。あなたの番です' : 'あなたの番です'
  return passed ? 'あなたは置けないのでパスです' : '相手が考えています'
}

type Result = { title: string; picture: string; field: 'wins' | 'losses' | 'draws'; sound: SoundEvent }

function resultOf(color: Color, board: Game['board']): Result {
  const difference = count(board, color) - count(board, -color as Color)
  if (difference > 0) return { title: 'あなたの勝ち！', picture: icon('trophy') + icon('person'), field: 'wins', sound: { type: 'won' } }
  if (difference < 0) return { title: '相手の勝ち', picture: icon('trophy') + icon('robot'), field: 'losses', sound: { type: 'lost' } }
  return { title: '引き分け', picture: `${icon('person')}＝${icon('robot')}`, field: 'draws', sound: { type: 'draw' } }
}

let replyTimer = 0
let passTimer = 0

/** 石を置き、裏返る動きと音を付ける。 */
function put(cell: number) {
  const before = match.game
  const game = play(before, cell)
  if (!game) return
  const byPlayer = before.turn === match.color
  const turns: number[] = []
  cells.forEach((button, i) => {
    const turned = before.board[i] !== 0 && before.board[i] !== game.board[i]
    const distance = Math.max(Math.abs((i % SIZE) - (cell % SIZE)), Math.abs(Math.floor(i / SIZE) - Math.floor(cell / SIZE)))
    if (turned) turns.push(distance)
    button.style.setProperty('--wait', `${distance * TURN_MS}ms`)
    button.classList.toggle('turned', turned)
    button.classList.toggle('placed', i === cell)
  })
  show(game)
  sound({ type: 'place', turns }, byPlayer)
  if (!game.turn) finish(byPlayer)
  else if (game.passed) sound({ type: 'pass' }, byPlayer)
}

function sound(event: SoundEvent, byPlayer: boolean) {
  // 自分の操作の直後なら、音が止まっていてもすぐ動き出す
  if (soundOn) playSound(event, byPlayer)
}

/** 盤面を出して保存し、相手の番なら少し待って置かせる。いつ閉じても、続きから遊べる。 */
function show(game: Game) {
  match = { ...match, game }
  clearTimeout(replyTimer)
  ending.close()
  save(MATCH_KEY, formatMatch(match))
  render()
  announcePass()
  if (game.turn !== -match.color) return
  replyTimer = window.setTimeout(reply, game.passed ? PASS_MS : REPLY_MS)
}

/** パスになったら、どちらがパスかを盤面の上に大きく出し、しばらくしたら消す。出ている間も石は置ける。 */
function announcePass() {
  const { color, game } = match
  clearTimeout(passTimer)
  pass.hidden = true
  if (!game.passed) return
  const side = -game.turn! as Color
  pass.dataset.disc = side === BLACK ? 'black' : 'white'
  // 記号だけでは伝わらなかったので、どちらがパスかを言葉で出す
  const [picture, name] = side === color ? [icon('person'), 'あなた'] : [icon('robot'), '相手']
  pass.innerHTML = `<span class="stone"></span>${picture}<b>${name}はパス</b><small>置ける場所がありません</small>`
  passTimer = window.setTimeout(() => {
    pass.hidden = false
    passTimer = window.setTimeout(() => (pass.hidden = true), PASS_MS - PASS_SHOW_MS)
  }, PASS_SHOW_MS)
}

function reply() {
  const { game, level, seed } = match
  // 戻して同じ手を打ったら、相手も同じ手を返す。良い返事が出るまで引き直せないようにする
  put(chooseMove(game.board, game.turn!, level, randomAt(seed, game.moves.length * REPLY_DRAWS)))
}

const stone = (color: Color) => `<span data-disc="${color === BLACK ? 'black' : 'white'}"><span class="stone"></span></span>`

function finish(byPlayer: boolean) {
  const { level, color, game, undos } = match
  const { field, sound: event } = resultOf(color, game.board)
  const record = recordOf(level)
  record[field]++
  records.set(level, formatRecord(record))
  save(recordKey(level), formatRecord(record))
  render()
  sound(event, byPlayer)
  const { rank } = recordPlay(recordBook(level), differenceOf(match), { undos })
  const winner = Math.sign(differenceOf(match)) * color
  boardElement.dataset.winner = winner === BLACK ? 'black' : winner === WHITE ? 'white' : ''
  ending.start(LOOK_MS, outcomeOf(rank))
}

const differenceOf = ({ color, game: { board } }: Match) => count(board, color) - count(board, -color as Color)

/** 終わった対局の結果。 */
function outcomeOf(rank: number): Outcome {
  const { level, color, game, undos } = match
  const { title, field } = resultOf(color, game.board)
  panelTitle.textContent = title
  panelTitle.classList.toggle('good', field === 'wins')
  return {
    label: '石の差',
    score: differenceOf(match),
    details: [
      ['あなた', `${stone(color)}${count(game.board, color)}個`],
      ['相手', `${stone(-color as Color)}${count(game.board, -color as Color)}個`],
      ['戻した回数', `${undos}回`],
      ['通算', describeRecord(recordOf(level))],
    ],
    heading: `最高記録 ${LEVEL_NAMES[level]}`,
    records: loadRecords(recordBook(level)),
    rank,
    celebrate: field === 'wins',
    ...differenceView,
    format: (difference) => (difference > 0 ? `+${difference}` : difference < 0 ? `−${-difference}` : '0'),
  }
}

/** 動きを付けずに、別の局面にする。 */
function jump(game: Game) {
  for (const button of cells) button.classList.remove('turned', 'placed')
  show(game)
}

const option = (value: string) => chooser.querySelector<HTMLInputElement>(`input[value="${value}"]`)!

function showChooser() {
  for (const level of LEVELS) option(level).parentElement!.querySelector('small')!.textContent = markRecord(recordOf(level))
  option(match.level).checked = true
  option(match.color === BLACK ? 'black' : 'white').checked = true
  chooser.hidden = false
  render()
  option(match.level).focus({ preventScroll: true })
}

function closeChooser() {
  if (chooser.hidden) return
  chooser.hidden = true
  render()
  newButton.focus({ preventScroll: true })
}

function start() {
  match.level = LEVELS.find((level) => option(level).checked)!
  match.color = option('black').checked ? BLACK : WHITE
  closeChooser()
  restart()
}

function restart() {
  match.undos = 0
  match.seed = randomSeed()
  jump(createGame())
}

undoButton.addEventListener('click', () => {
  const previous = undo(match.game, match.color)
  if (!previous) return
  match.undos++
  jump(previous)
})
newButton.addEventListener('click', showChooser)
element('change').addEventListener('click', showChooser)
element('start').addEventListener('click', start)
element('close').addEventListener('click', closeChooser)
element('again').addEventListener('click', restart)
element('look').addEventListener('click', () => {
  ending.close()
  newButton.focus({ preventScroll: true })
})
setUpHelp()
setUpRecords(
  () => LEVELS.map((level) => ({ book: recordBook(level), name: LEVEL_NAMES[level] })),
  differenceView,
)

window.addEventListener('keydown', (event) => event.key === 'Escape' && closeChooser())

if (saved) show(match.game)
else {
  // 初めて開いたときは、強さと色を選んでもらう
  render()
  showChooser()
}
