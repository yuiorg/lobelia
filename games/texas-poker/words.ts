import type { Move } from './game.ts'
import { describeHand, explainWin } from './hands.ts'

const count = (chips: number) => `${chips.toLocaleString('ja-JP')}枚`

/** ボタンの言葉。sub は、下に小さく添える言葉。 */
type Label = { name: string; sub: string }
export type Words = {
  hand: string
  pot: string
  dealer: string
  /** 直前にしたこと。bet は、今の周で出している数。 */
  did: (move: Move, bet: number, big: boolean) => string
  fold: Label
  check: Label
  call: (amount: number, all: boolean) => Label
  raise: Label
  /** 上げる数の、少ない順の4つ。 */
  sizes: readonly [string, string, string, string]
  askMove: (call: number) => string
  askRaise: string
  allIn: string
  folded: string
  everyoneFolded: string
  split: string
  describe: (strength: number) => string
  explain: (winner: number, loser: number) => string
}

/** はじめての人に出す、ふだんの言葉。ボタンには、決まった言い方も小さく添えて、覚えられるようにする。 */
export const PLAIN: Words = {
  hand: '勝負',
  pot: '場に',
  dealer: '親',
  did: (move, bet) => ({ blind: `参加料 ${bet}`, fold: '降りた', check: '賭けない', call: `合わせた ${bet}`, raise: `増やした ${bet}` })[move],
  fold: { name: '降りる', sub: 'フォールド' },
  check: { name: '賭けない', sub: 'チェック' },
  call: (amount, all) => ({ name: all ? `全部の${count(amount)}` : `${count(amount)}出す`, sub: 'コール' }),
  raise: { name: '増やす', sub: 'レイズ' },
  sizes: ['少し', 'ふつう', '多め', '全部'],
  askMove: (call) => (call === 0 ? '賭けずに続けられます' : `続けるには ${count(call)}`),
  askRaise: '何枚出す？',
  allIn: '全部賭けた勝負！',
  folded: 'あなたは降りました',
  everyoneFolded: 'ほかのみんなが降りました',
  split: '同じ強さなので、分け合います',
  describe: (strength) => describeHand(strength),
  explain: (winner, loser) => explainWin(winner, loser),
}

/** 知っている人に出す、ポーカーの決まった言い方。 */
export const EXPERT: Words = {
  hand: 'ハンド',
  pot: 'ポット',
  dealer: 'BTN',
  did: (move, bet, big) => ({ blind: `${big ? 'BB' : 'SB'} ${bet}`, fold: 'フォールド', check: 'チェック', call: `コール ${bet}`, raise: `レイズ ${bet}` })[move],
  fold: { name: 'フォールド', sub: '' },
  check: { name: 'チェック', sub: '' },
  call: (amount, all) => ({ name: all ? 'オールイン' : 'コール', sub: count(amount) }),
  raise: { name: 'レイズ', sub: '' },
  sizes: ['最小', '1/2', 'ポット', 'ALL IN'],
  askMove: (call) => (call === 0 ? 'チェックできます' : `コール ${count(call)}`),
  askRaise: 'レイズ額',
  allIn: 'オールイン！',
  folded: 'フォールドしました',
  everyoneFolded: '全員フォールド',
  split: 'チョップ（スプリットポット）',
  describe: (strength) => describeHand(strength, true),
  explain: (winner, loser) => explainWin(winner, loser, true),
}
