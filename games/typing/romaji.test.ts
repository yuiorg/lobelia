import { describe, expect, it } from 'vitest'
import { chunksAt, isDone, restKeys, startTyping, typeKey } from './romaji.ts'
import { LENGTHS, LEVELS, WORDS } from './words.ts'

/** keys をすべて打つ。途中で打てなくなったら null。 */
function typeAll(kana: string, keys: string) {
  let typing = startTyping(kana)
  for (const key of keys) {
    const next = typeKey(typing, key)
    if (!next) return null
    typing = next
  }
  return typing
}
const accepts = (kana: string, keys: string) => {
  const typing = typeAll(kana, keys)
  return typing !== null && isDone(typing)
}

describe('打ち方', () => {
  it.each([
    ['し', ['shi', 'si', 'ci']],
    ['しゃしん', ['shashinn', 'syasinn', 'shixyasinn', 'silyashixn']],
    ['ちゅうい', ['chuui', 'tyuui', 'tixyuui']],
    ['じゃがいも', ['jagaimo', 'zyagaimo', 'jyagaimo']],
    ['ふぁいと', ['faito', 'fuxaito', 'hulaito']],
    ['ぱーてぃー', ['pa-thi-', 'pa-texi-']],
  ])('「%s」は、どの打ち方でも打てる', (kana, all) => {
    for (const keys of all) expect(accepts(kana, keys), keys).toBe(true)
  })

  it('「っ」は、次の字を重ねても、1文字だけでも打てる', () => {
    for (const keys of ['kitte', 'kixtute', 'kiltsute']) expect(accepts('きって', keys), keys).toBe(true)
    for (const keys of ['icchi', 'itti', 'ixtuchi']) expect(accepts('いっち', keys), keys).toBe(true)
    expect(accepts('きって', 'kite')).toBe(false)
  })

  it('「ん」は、別の字にならないときだけ、n を1回にできる', () => {
    for (const keys of ['sanpo', 'sannpo', 'saxnpo']) expect(accepts('さんぽ', keys), keys).toBe(true)
    for (const [kana, one, two] of [
      ['かんな', 'kana', 'kannna'],
      ['ほんや', 'honya', 'honnya'],
      ['てんいん', 'tenin', 'tenninn'],
    ]) {
      expect(accepts(kana, one), one).toBe(false)
      expect(accepts(kana, two), two).toBe(true)
    }
  })

  it('打った文字に合わせて、残りの打ち方が変わる', () => {
    expect(restKeys(startTyping('しんぶん'))).toBe('shinbunn')
    expect(restKeys(typeAll('しんぶん', 's')!)).toBe('hinbunn')
    expect(restKeys(typeAll('しんぶん', 'si')!)).toBe('nbunn')
    expect(restKeys(typeAll('しんぶん', 'sinn')!)).toBe('bunn')
  })
})

describe('お題', () => {
  const all = LEVELS.flatMap((level) => WORDS[level].map((word) => ({ ...word, level })))

  it('どのお題も、画面に出るとおりに打ち切れて、画面のキーボードで足りる', () => {
    for (const { kana } of all) {
      const keys = restKeys(startTyping(kana))
      expect(keys).toMatch(/^[a-z-]+$/)
      expect(accepts(kana, keys), kana).toBe(true)
    }
  })

  it('ある打ち方の途中が、別の打ち方の終わりになっていない', () => {
    // なっていると、長いほうの打ち方ができなくなる
    for (const { kana } of all) {
      for (let i = 0; i < kana.length; i++) {
        const keys = chunksAt(kana, i).map((chunk) => chunk.keys)
        for (const a of keys) expect(keys.filter((b) => b !== a && b.startsWith(a)), `${kana} ${a}`).toEqual([])
      }
    }
  })

  it('同じお題がなく、難しさに合う長さで、数が足りている', () => {
    expect(new Set(all.map(({ text }) => text)).size).toBe(all.length)
    for (const { text, kana, level } of all) {
      const [min, max] = LENGTHS[level]
      expect(kana.length, text).toBeGreaterThanOrEqual(min)
      expect(kana.length, text).toBeLessThanOrEqual(max)
    }
    for (const level of LEVELS) expect(WORDS[level].length).toBeGreaterThanOrEqual(50)
  })
})
