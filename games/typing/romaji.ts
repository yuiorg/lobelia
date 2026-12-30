/** かなごとの打ち方。はじめに書いたものを画面に出し、ほかの打ち方でも打てる。 */
const SPELLINGS: ReadonlyMap<string, readonly string[]> = new Map(
  `
あ a|い i yi|う u wu whu|え e|お o
か ka ca|き ki|く ku cu qu|け ke|こ ko co
さ sa|し shi si ci|す su|せ se ce|そ so
た ta|ち chi ti|つ tsu tu|て te|と to
な na|に ni|ぬ nu|ね ne|の no
は ha|ひ hi|ふ fu hu|へ he|ほ ho
ま ma|み mi|む mu|め me|も mo
や ya|ゆ yu|よ yo
ら ra|り ri|る ru|れ re|ろ ro
わ wa|を wo|ー -
が ga|ぎ gi|ぐ gu|げ ge|ご go
ざ za|じ ji zi|ず zu|ぜ ze|ぞ zo
だ da|ぢ di|づ du|で de|ど do
ば ba|び bi|ぶ bu|べ be|ぼ bo
ぱ pa|ぴ pi|ぷ pu|ぺ pe|ぽ po
ぁ xa la|ぃ xi li|ぅ xu lu|ぇ xe le|ぉ xo lo
ゃ xya lya|ゅ xyu lyu|ょ xyo lyo|っ xtu ltu xtsu ltsu
きゃ kya|きゅ kyu|きょ kyo|ぎゃ gya|ぎゅ gyu|ぎょ gyo
しゃ sha sya|しゅ shu syu|しょ sho syo|しぇ she sye
じゃ ja zya jya|じゅ ju zyu jyu|じょ jo zyo jyo|じぇ je zye jye
ちゃ cha tya cya|ちゅ chu tyu cyu|ちょ cho tyo cyo|ちぇ che tye cye
にゃ nya|にゅ nyu|にょ nyo|ひゃ hya|ひゅ hyu|ひょ hyo
びゃ bya|びゅ byu|びょ byo|ぴゃ pya|ぴゅ pyu|ぴょ pyo
みゃ mya|みゅ myu|みょ myo|りゃ rya|りゅ ryu|りょ ryo
ふぁ fa|ふぃ fi|ふぇ fe|ふぉ fo
てぃ thi|でぃ dhi|でゅ dhu|とぅ twu|どぅ dwu
うぃ wi|うぇ we|うぉ who
`
    .trim()
    .split(/[\n|]/)
    .map((line) => {
      const [kana, ...spellings] = line.split(' ')
      return [kana, spellings]
    }),
)

/** 続けて打つひとかたまり。length は、打ち終えると進むかなの数。 */
type Chunk = { keys: string; length: number }

/** kana の position から始まる打ち方を、画面に出したい順にすべて返す。打てない文字なら空になる。 */
export function chunksAt(kana: string, position: number): Chunk[] {
  const one = kana.slice(position, position + 1)
  if (one === 'ん') {
    // 「ん」は、次の音とつながって別の字にならないときだけ、n を1回にできる
    return [
      ...chunksAt(kana, position + 1)
        .filter(({ keys }) => /^[^aiueoyn]/.test(keys))
        .map(({ keys, length }) => ({ keys: `n${keys}`, length: length + 1 })),
      { keys: 'nn', length: 1 },
      { keys: 'xn', length: 1 },
    ]
  }
  const two = kana.slice(position, position + 2)
  const chunks = [two.length === 2 ? two : '', one].flatMap((part) =>
    (SPELLINGS.get(part) ?? []).map((keys) => ({ keys, length: part.length })),
  )
  if (one !== 'っ') return chunks
  // 「っ」は、次の字のはじめを2回打つ
  const doubled = chunksAt(kana, position + 1)
    .filter(({ keys }) => /^[^aiueon-]/.test(keys))
    .map(({ keys, length }) => ({ keys: keys[0] + keys, length: length + 1 }))
  return [...doubled, ...chunks]
}

/** 1つのお題を打っている途中。position までのかなは打ち終え、current は次のかたまりの打ったところまで。 */
export type Typing = { kana: string; position: number; current: string; typed: string }

export const startTyping = (kana: string): Typing => ({ kana, position: 0, current: '', typed: '' })

export const isDone = ({ kana, position }: Typing) => position === kana.length

/** キーを1つ打つ。どの打ち方にも合わなければ null。 */
export function typeKey(typing: Typing, key: string): Typing | null {
  const current = typing.current + key
  const matches = chunksAt(typing.kana, typing.position).filter(({ keys }) => keys.startsWith(current))
  if (matches.length === 0) return null
  const typed = typing.typed + key
  const finished = matches.find(({ keys }) => keys === current)
  if (!finished) return { ...typing, current, typed }
  return { ...typing, position: typing.position + finished.length, current: '', typed }
}

/** 残りの打ち方の例。それまでの打ち方に合わせて変わる。 */
export function restKeys({ kana, position, current }: Typing): string {
  let rest = ''
  while (position < kana.length) {
    const chunk = chunksAt(kana, position).find(({ keys }) => keys.startsWith(current))
    if (!chunk) throw new Error(`「${kana}」には、打てない字があります`)
    rest += chunk.keys.slice(current.length)
    position += chunk.length
    current = ''
  }
  return rest
}
