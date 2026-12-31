import { expect, it } from 'vitest'
import { CHANGE, FLICK_ROWS, nextKana, typeKana } from './flick.ts'
import { isDone, startTyping } from './romaji.ts'
import { LEVELS, WORDS } from './words.ts'

function typeAll(kana: string, inputs: readonly string[]) {
  let typing = startTyping(kana)
  for (const input of inputs) {
    const next = typeKana(typing, input)
    if (!next) return null
    typing = next
  }
  return typing
}
const accepts = (kana: string, ...inputs: string[]) => {
  const typing = typeAll(kana, inputs)
  return typing !== null && isDone(typing)
}

it('かなはそのまま、濁る字や小さい字は、あとから印を付けて打つ', () => {
  expect(accepts('ねこ', 'ね', 'こ')).toBe(true)
  expect(accepts('が', 'か', CHANGE)).toBe(true)
  expect(accepts('が', 'か', '゛')).toBe(true)
  expect(accepts('きゃ', 'き', 'や', CHANGE)).toBe(true)
  expect(accepts('きゃ', 'き', 'や', '小')).toBe(true)
  expect(accepts('らーめん', 'ら', 'ー', 'め', 'ん')).toBe(true)
})

it('2回変わる字は、続けて押しても、向きで選んでも打てる', () => {
  expect(accepts('ぱ', 'は', CHANGE, CHANGE)).toBe(true)
  expect(accepts('ぱ', 'は', '゜')).toBe(true)
  expect(accepts('ぱ', 'は', '゛', '゜')).toBe(true)
  expect(accepts('っ', 'つ', CHANGE)).toBe(true)
  expect(accepts('づ', 'つ', CHANGE, CHANGE)).toBe(true)
  expect(accepts('づ', 'つ', '゛')).toBe(true)
})

it('違う字や、合わない印は受け付けない', () => {
  expect(typeAll('ねこ', ['な'])).toBeNull()
  // 印を付ける前に、次の字へ進めない
  expect(typeAll('がか', ['か', 'か'])).toBeNull()
  // 印のいらない字に付けたり、違う印を付けたりできない
  expect(typeAll('かさ', ['か', CHANGE])).toBeNull()
  expect(typeAll('が', ['か', '小'])).toBeNull()
  expect(typeAll('っ', ['つ', '゛'])).toBeNull()
  expect(typeAll('ば', ['は', '゜'])).toBeNull()
})

it('どのお題も、案内のとおりに、画面のキーだけで打ち切れる', () => {
  const inputs = new Set(FLICK_ROWS.flat().flatMap((key) => key ?? []))
  for (const { kana } of LEVELS.flatMap((level) => WORDS[level])) {
    let typing = startTyping(kana)
    while (!isDone(typing)) {
      const input = nextKana(typing)
      expect(inputs.has(input), `${kana} ${input}`).toBe(true)
      const next = typeKana(typing, input)
      if (!next) throw new Error(`「${kana}」の「${input}」が打てません`)
      typing = next
    }
  }
})
