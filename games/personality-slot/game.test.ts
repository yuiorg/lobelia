import { expect, it } from 'vitest'
import { addFound, nearest, newDay, parseDay, parseFound, stopAt, typeOf, withStop } from './game.ts'
import { REELS, TYPES } from './types.ts'

/** key の文字を、リールの順に1つずつ。 */
const lettersOf = (key: string) => [...key.replace('-', '')]

it('文字の組み合わせごとに、名前も文も違う64タイプがある', () => {
  expect(TYPES).toHaveLength(64)
  for (const pick of ['key', 'name', 'words'] as const) expect(new Set(TYPES.map((type) => type[pick])).size, pick).toBe(64)
})

it('真ん中にいちばん近い文字で止まり、1周しても続く', () => {
  expect([0.4, 0.6, 1.4, 1.6, 7.4].map((position) => stopAt(0, nearest(position)))).toEqual(['E', 'I', 'I', 'E', 'I'])
})

it('6本とも止めるとタイプが決まり、止めたリールは変わらない', () => {
  let day = withStop(newDay('2027-01-01'), 5, 'S')
  ;['I', 'N', 'F', 'P'].forEach((letter, reel) => (day = withStop(day, reel, letter)))
  expect(typeOf(day)).toBeUndefined()
  day = withStop(withStop(day, 0, 'E'), 4, 'A')
  expect(day.stops).toEqual(['I', 'N', 'F', 'P', 'A', 'S'])
  expect(typeOf(day)).toMatchObject({ key: 'INFP-AS', name: '雲と競走する人' })
})

it('どの文字で止めても、その組み合わせのタイプになる', () => {
  for (const type of TYPES) {
    const letters = lettersOf(type.key)
    expect(typeOf(letters.reduce((day, letter, reel) => withStop(day, reel, letter), newDay('2027-01-01')))).toBe(type)
    letters.forEach((letter, reel) => expect(REELS[reel].map((stop) => stop.letter)).toContain(letter))
  }
})

it('その日の分だけを読み戻し、別の日の分や壊れた分は、回していないことにする', () => {
  const day = withStop(newDay('2027-01-01'), 1, 'N')
  const saved = JSON.stringify(day)
  expect(parseDay(saved, '2027-01-01')).toEqual(day)
  expect(parseDay(saved, '2027-01-02')).toEqual(newDay('2027-01-02'))
  const wrong = JSON.stringify({ ...day, stops: ['N', null, null, null, null, null] })
  for (const broken of [null, '', 'null', '{}', '[', wrong]) expect(parseDay(broken, '2027-01-01')).toEqual(newDay('2027-01-01'))
})

it('絵のリールだったころの分は、回していないことにし、記録からも外す', () => {
  const old = JSON.stringify({ date: '2027-01-01', stops: ['rocket', 'book', 'drum'] })
  expect(parseDay(old, '2027-01-01')).toEqual(newDay('2027-01-01'))
  expect(parseFound(JSON.stringify({ 'rocket-book-drum': { count: 1, last: '2027-01-01' } }))).toEqual({})
})

it('出たタイプは日ごとに1回だけ数え、壊れた分は捨てる', () => {
  const [a, b] = TYPES.map(({ key }) => key)
  let found = addFound({}, a, '2027-01-01')
  expect(addFound(found, a, '2027-01-01')).toBe(found)
  found = addFound(addFound(found, b, '2027-01-02'), a, '2027-01-03')
  expect(found).toEqual({ [a]: { count: 2, last: '2027-01-03' }, [b]: { count: 1, last: '2027-01-02' } })
  expect(parseFound(JSON.stringify({ ...found, [b]: { count: 'x' }, nothing: { count: 1, last: '2027-01-01' } }))).toEqual({ [a]: found[a] })
  for (const broken of [null, '', 'null', '[', '5']) expect(parseFound(broken)).toEqual({})
})
