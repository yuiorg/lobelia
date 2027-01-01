import { expect, it } from 'vitest'
import { addFound, nearest, newDay, parseDay, parseFound, stopAt, typeOf, withStop } from './game.ts'
import { REELS, TYPES } from './types.ts'

it('絵の組み合わせごとに、名前も文も違う64タイプがある', () => {
  expect(TYPES).toHaveLength(64)
  for (const pick of ['key', 'name', 'words'] as const) expect(new Set(TYPES.map((type) => type[pick])).size, pick).toBe(64)
})

it('真ん中にいちばん近い絵で止まり、1周しても続く', () => {
  expect([0.4, 0.6, 3.4, 3.6, 7.6].map((position) => stopAt(0, nearest(position)))).toEqual(['rocket', 'loupe', 'turtle', 'rocket', 'rocket'])
})

it('3本とも止めるとタイプが決まり、止めたリールは変わらない', () => {
  let day = newDay('2027-01-01')
  day = withStop(day, 2, 'balloon')
  day = withStop(day, 0, 'dice')
  expect(typeOf(day)).toBeUndefined()
  day = withStop(withStop(day, 0, 'rocket'), 1, 'chest')
  expect(day.stops).toEqual(['dice', 'chest', 'balloon'])
  expect(typeOf(day)?.name).toBe('道ばたの王冠ハンター')
})

it('どの絵で止めても、その組み合わせのタイプになる', () => {
  for (const type of TYPES) {
    const day = type.stops.reduce((day, stop, reel) => withStop(day, reel, stop), newDay('2027-01-01'))
    expect(typeOf(day)).toBe(type)
    type.stops.forEach((stop, reel) => expect(REELS[reel].stops.map(({ id }) => id)).toContain(stop))
  }
})

it('その日の分だけを読み戻し、別の日の分や壊れた分は、回していないことにする', () => {
  const day = withStop(newDay('2027-01-01'), 1, 'book')
  const saved = JSON.stringify(day)
  expect(parseDay(saved, '2027-01-01')).toEqual(day)
  expect(parseDay(saved, '2027-01-02')).toEqual(newDay('2027-01-02'))
  const wrong = JSON.stringify({ ...day, stops: ['book', null, null] })
  for (const broken of [null, '', 'null', '{}', '[', wrong]) expect(parseDay(broken, '2027-01-01')).toEqual(newDay('2027-01-01'))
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
