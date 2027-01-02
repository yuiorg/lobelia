import { describe, expect, it } from 'vitest'
import { shuffle } from '../../src/cards.ts'
import type { Card } from '../../src/cards.ts'
import { randomAt } from '../../src/random.ts'
import { bestFive, describeHand, explainWin, handCards, handName, strengthOf } from './hands.ts'

const SUITS = 'shcd'
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']
/** 「As 10h」のように書いたカードを番号にする。s スペード、h ハート、c クラブ、d ダイヤ。 */
const cards = (text: string): Card[] => text.split(' ').map((card) => SUITS.indexOf(card.at(-1)!) * 13 + RANKS.indexOf(card.slice(0, -1)))
const strength = (text: string) => strengthOf(cards(text))

describe('役の強さ', () => {
  /** 強い順。 */
  const ORDER: [string, string][] = [
    ['10h Jh Qh Kh Ah 2c 2d', 'ロイヤルフラッシュ'],
    ['5s 6s 7s 8s 9s Ah Ad', 'ストレートフラッシュ'],
    ['As 2s 3s 4s 5s Kh Kd', 'ストレートフラッシュ'],
    ['9s 9h 9c 9d Ks Kh 2c', 'フォーカード'],
    ['9s 9h 9c 9d Qs Qh Qd', 'フォーカード'],
    ['Ks Kh Kc 2d 2s 9h 8c', 'フルハウス'],
    ['Qs Qh Qc As Ah 3d 4d', 'フルハウス'],
    ['Qs Qh Qc Js Jh Jd 4d', 'フルハウス'],
    ['Ah 9h 7h 4h 2h Ks Kd', 'フラッシュ'],
    ['Ah 9h 7h 3h 2h Ks Qd', 'フラッシュ'],
    ['10s Jh Qc Kd As 2h 2c', 'ストレート'],
    ['As 2h 3c 4d 5s Kh Kc', 'ストレート'],
    ['7s 7h 7c As Kh 3d 2c', 'スリーカード'],
    ['Ks Kh 3c 3d As 2h 2c', 'ツーペア'],
    ['Ks Kh 3c 3d Qs 9h 8c', 'ツーペア'],
    ['As Ah Kc 9d 7s 4h 2c', 'ワンペア'],
    ['As Ah Qc Jd 7s 4h 2c', 'ワンペア'],
    ['As Kh Jc 9d 7s 4h 2c', '役なし'],
    ['As Kh Jc 9d 6s 4h 2c', '役なし'],
  ]
  it('7枚から役がわかり、強い順に並ぶ', () => {
    const strengths = ORDER.map(([text]) => strength(text))
    expect(strengths.map(handName)).toEqual(ORDER.map(([, name]) => name))
    expect(strengths).toEqual(strengths.toSorted((a, b) => b - a))
    expect(new Set(strengths).size).toBe(ORDER.length)
  })

  it('5枚に入らないカードの差では、勝ち負けがつかない', () => {
    expect(strength('10s Jh Qc Kd As 2h 2c')).toBe(strength('10s Jh Qc Kd As 9h 3c'))
    // ペアが3つあるとき、いちばん小さいペアより大きいカードがあれば、そちらを使う
    expect(strength('Ks Kh 8c 8d 5s 5h 9c')).toBe(strength('Ks Kh 8c 8d 9s 2h 3c'))
  })

  it('7枚をまとめて調べた強さは、5枚の組み合わせを全部調べたときと同じ', () => {
    const random = randomAt(3, 0)
    for (let i = 0; i < 1500; i++) {
      const seven = shuffle(random).slice(0, 7)
      const all = seven.flatMap((a, x) => seven.slice(x + 1).map((b) => strengthOf(seven.filter((card) => card !== a && card !== b))))
      expect(all).toHaveLength(21)
      expect(strengthOf(seven)).toBe(Math.max(...all))
      const five = bestFive(seven)
      expect(five).toHaveLength(5)
      expect(strengthOf(five)).toBe(strengthOf(seven))
    }
  })

  it('配られた2枚だけでも、役がわかる', () => {
    expect(describeHand(strength('Ks Kh'))).toBe('ワンペア（K）')
    expect(describeHand(strength('As 7h'))).toBe('役なし（最大A）')
  })
})

describe('見せ方', () => {
  it('役を作っているカードだけを光らせる', () => {
    expect(handCards(cards('Ks Kh 3c 3d As 2h 7c')).toSorted()).toEqual(cards('Ks Kh 3c 3d').toSorted())
    expect(handCards(cards('9s 9h 9c 9d Ks')).toSorted()).toEqual(cards('9s 9h 9c 9d').toSorted())
    expect(handCards(cards('As Kh Jc 9d 7s 4h 2c'))).toEqual([])
    expect(handCards(cards('As 2h 3c 4d 5s Kh Kc')).toSorted()).toEqual(cards('As 2h 3c 4d 5s').toSorted())
  })

  it('なぜ勝ったかを、短い言葉にする', () => {
    const why = (winner: string, loser: string) => explainWin(strength(winner), strength(loser))
    expect(why('7s 7h 7c As Kh', 'Ks Kh 3c 3d As')).toBe('ツーペアより強い')
    expect(why('7s 7h As Kh 2c', 'As Kh Jc 9d 7s')).toBe('相手は役なし')
    expect(why('Ks Kh As 3h 2c', 'Qs Qh As Kd 2d')).toBe('同じ役で、KとQの差')
    expect(why('Ks Kh As 3h 2c', 'Kc Kd Qs 3c 2d')).toBe('同じ役で、残りのカードがAとQ')
    expect(why('As Kh Jc 9d 7s', 'As Kh 10c 9d 7s')).toBe('どちらも役なしで、Jと10の差')
  })

  it('知っている人向けには、決まった言い方にする', () => {
    const why = (winner: string, loser: string) => explainWin(strength(winner), strength(loser), true)
    expect(describeHand(strength('As 7h'), true)).toBe('ハイカード（A）')
    expect(why('Ks Kh As 3h 2c', 'Qs Qh As Kd 2d')).toBe('ランクの差（KとQ）')
    expect(why('Ks Kh As 3h 2c', 'Kc Kd Qs 3c 2d')).toBe('キッカーの差（AとQ）')
    expect(why('7s 7h As Kh 2c', 'As Kh Jc 9d 7s')).toBe('相手はハイカード')
  })
})
