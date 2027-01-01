import { MAX_PEOPLE, MIN_PEOPLE } from './kuji.ts'

/** 結果を書き換えていないときの並び。hit は「あたり」が1つで残りは「はずれ」、order は「1番」から。 */
export type Kind = 'hit' | 'order'

/** 人数と、書き換えた名前と結果。空のものは、名前なし、決まった結果として扱う。 */
export type Setup = { people: number; kind: Kind; names: string[]; results: string[] }

export const MAX_LENGTH = 10

export const clampPeople = (people: number) => Math.min(MAX_PEOPLE, Math.max(MIN_PEOPLE, Math.round(people)))

const blank = () => Array.from({ length: MAX_PEOPLE }, () => '')
export const initialSetup = (): Setup => ({ people: 4, kind: 'hit', names: blank(), results: blank() })

export function defaultResult(kind: Kind, index: number): string {
  if (kind === 'order') return `${index + 1}番`
  return index === 0 ? 'あたり' : 'はずれ'
}

export const resultText = ({ kind, results }: Setup, index: number) => results[index] || defaultResult(kind, index)

/** 当たりの音を鳴らすか。「はずれ」を「当たりなし」のように書いたときは鳴らさない。 */
export const isHit = (text: string) => /^(大|特)?(当たり|当り|あたり|アタリ)[!！]*$/.test(text)

const texts = (value: unknown) => blank().map((_, i) => (Array.isArray(value) && typeof value[i] === 'string' ? value[i].slice(0, MAX_LENGTH) : ''))

/** 保存しておいた人数と名前を読む。読めない所は、はじめの値にする。 */
export function parseSetup(text: string | null): Setup {
  const initial = initialSetup()
  try {
    const { people, kind, names, results } = JSON.parse(text ?? '') as Partial<Setup>
    return {
      people: typeof people === 'number' && Number.isFinite(people) ? clampPeople(people) : initial.people,
      kind: kind === 'order' ? 'order' : 'hit',
      names: texts(names),
      results: texts(results),
    }
  } catch {
    return initial
  }
}
