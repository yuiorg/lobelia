import type { Typing } from './romaji.ts'

/** 「小゛゜」のキー。押すたびに、直前の字が「は→ば→ぱ→は」のように変わる。 */
export const CHANGE = '小゛゜'
const MARKS = [CHANGE, '゛', '小', '゜'] as const

/** フリックで打つキー。並びは、中央、左、上、右、下。何もない向きは空にする。 */
export type FlickKey = readonly [center: string, left: string, up: string, right: string, down: string]

export const FLICK_ROWS: readonly (readonly (FlickKey | null)[])[] = [
  [key('あいうえお'), key('かきくけこ'), key('さしすせそ')],
  [key('たちつてと'), key('なにぬねの'), key('はひふへほ')],
  [key('まみむめも'), ['や', '', 'ゆ', '', 'よ'], key('らりるれろ')],
  [[CHANGE, '゛', '小', '゜', ''], ['わ', 'を', 'ん', 'ー', ''], null],
]

function key(letters: string): FlickKey {
  return [...letters] as unknown as FlickKey
}

/** 「小゛゜」で変わる順。はじめの字は、キーから直接打てる。 */
const CYCLES = (
  'かが きぎ くぐ けげ こご さざ しじ すず せぜ そぞ ただ ちぢ つっづ てで とど ' +
  'はばぱ ひびぴ ふぶぷ へべぺ ほぼぽ あぁ いぃ うぅ えぇ おぉ やゃ ゆゅ よょ'
).split(' ')

const cycleOf = (letter: string) => CYCLES.find((cycle) => cycle.includes(letter)) ?? letter

function markOf(letter: string) {
  if ('ぁぃぅぇぉっゃゅょ'.includes(letter)) return '小'
  return 'ぱぴぷぺぽ'.includes(letter) ? '゜' : '゛'
}

/** 直前の字に印を付ける。付けられなければ null。 */
function change(letter: string, mark: string): string | null {
  const cycle = cycleOf(letter)
  if (cycle.length === 1) return null
  if (mark === CHANGE) return cycle[(cycle.indexOf(letter) + 1) % cycle.length]
  return [...cycle].slice(1).find((other) => markOf(other) === mark) ?? null
}

/** かなか印を1つ打つ。「が」は「か」のあとに印を付けて打つので、「か」まで打つと current に残る。合わなければ null。 */
export function typeKana(typing: Typing, input: string): Typing | null {
  const { kana, position, current } = typing
  const target = kana[position]
  const cycle = cycleOf(target)
  const isMark = (MARKS as readonly string[]).includes(input)
  // 打った字を待っている間は印だけ、待っていなければ字だけを受け付ける
  if (isMark !== (current !== '')) return null
  const reached = isMark ? change(current, input) : input === cycle[0] ? input : null
  // 「っ」のつもりで「づ」にしたときなど、行きすぎたらまちがいにする
  if (!reached || cycle.indexOf(reached) > cycle.indexOf(target)) return null
  const typed = typing.typed + input
  if (reached === target) return { ...typing, position: position + 1, current: '', typed }
  return { ...typing, current: reached, typed }
}

/** 次に打つかなか、「小゛゜」のキー。 */
export const nextKana = ({ kana, position, current }: Typing) => (current ? CHANGE : cycleOf(kana[position])[0])
