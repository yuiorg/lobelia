import { expect, it } from 'vitest'
import { addFound, newDay, parseDay, parseFound, spin, typeOf } from './game.ts'
import { TYPES } from './types.ts'

/** key の文字を、リールの順に1つずつ。 */
const lettersOf = (key: string) => [...key.replace('-', '')]

it('文字の組み合わせごとに、名前も文も違う64タイプがある', () => {
  expect(TYPES).toHaveLength(64)
  for (const pick of ['key', 'name', 'words'] as const) expect(new Set(TYPES.map((type) => type[pick])).size, pick).toBe(64)
})

it('役職名は、はじめの4文字で決まり、16個とも違う', () => {
  expect(new Set(TYPES.map(({ role }) => role)).size).toBe(16)
  expect(new Set(TYPES.map(({ group, role }) => `${group} ${role}`)).size).toBe(16)
})

it('割合は、どのタイプも0より大きく、全部で100%になる', () => {
  expect(TYPES.every(({ share }) => Number.isInteger(share) && share > 0)).toBe(true)
  // 元の割合が四捨五入されている分だけ、1万からずれる
  expect(Math.abs(TYPES.reduce((sum, { share }) => sum + share, 0) - 10_000)).toBeLessThanOrEqual(32)
  expect(TYPES.find(({ key }) => key === 'ISFJ-TC')).toMatchObject({ share: 1309, rarity: 1 })
  expect(TYPES.find(({ key }) => key === 'ISFP-AC')).toMatchObject({ share: 1, rarity: 5 })
})

it('割合のとおりに出る。同じ間隔で調べると、数が割合とちょうど同じになる', () => {
  const total = TYPES.reduce((sum, { share }) => sum + share, 0)
  const counts = new Map<string, number>()
  for (let i = 0; i < total; i++) {
    const { key } = typeOf(spin(newDay('2027-01-01'), () => (i + 0.5) / total))!
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  expect(Object.fromEntries(counts)).toEqual(Object.fromEntries(TYPES.map(({ key, share }) => [key, share])))
})

it('★が多いほど出にくく、1から5まである', () => {
  const sorted = [...TYPES].sort((a, b) => a.share - b.share).map(({ rarity }) => rarity)
  expect(sorted).toEqual([...sorted].sort((a, b) => b - a))
  expect(new Set(sorted)).toEqual(new Set([1, 2, 3, 4, 5]))
})

it('決まった文字は、もう一度回しても変わらない', () => {
  const half = { date: '2027-01-01', stops: ['I', null, 'F', null, null, 'S'] }
  expect(typeOf(half)).toBeUndefined()
  // 合うタイプの中の、いちばん前といちばん後ろが出る
  const keys = [0, 0.999].map((value) => typeOf(spin(half, () => value))!.key)
  expect(new Set(keys).size).toBe(2)
  for (const key of keys) expect(key).toMatch(/^I.F.-.S$/)
  const day = { date: '2027-01-01', stops: ['I', 'N', 'F', 'P', 'T', 'S'] }
  expect(typeOf(day)).toMatchObject({ role: '空想家', name: '同じページの旅人' })
  expect(spin(day, () => 0)).toEqual(day)
})

it('どの文字の組み合わせも、その文字のタイプになる', () => {
  for (const type of TYPES) expect(typeOf({ date: '2027-01-01', stops: lettersOf(type.key) })).toBe(type)
})

it('その日の分だけを読み戻し、別の日の分や壊れた分は、回していないことにする', () => {
  const day = { date: '2027-01-01', stops: [null, 'N', null, null, null, null] }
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
