import type { Level } from './ai.ts'
import { createGame, replay } from './game.ts'
import type { Game } from './game.ts'
import { BLACK, SIZE, WHITE } from './rules.ts'
import type { Color } from './rules.ts'

export const LEVELS: readonly Level[] = ['easy', 'normal', 'hard']

/** 1回の対局。color は、遊んでいる人の石の色。undos は、この対局で戻した回数。seed は、相手の手を決める乱数の種。 */
export type Match = { level: Level; color: Color; game: Game; undos: number; seed: number }

/** 強さ、色、置いたマス、戻した回数、乱数の種を残す。マスは、左の列から a〜h、上の行から 1〜8 とする、リバーシの決まった書き方にする。 */
export function formatMatch({ level, color, game, undos, seed }: Match): string {
  const moves = game.moves.map((cell) => `${'abcdefgh'[cell % SIZE]}${Math.floor(cell / SIZE) + 1}`)
  return `${level} ${color === BLACK ? 'black' : 'white'} ${moves.join('')} ${undos} ${seed}`
}

/**
 * 保存した対局に戻す。なかったり壊れていたりしたら null。強さと色が読めれば、終わった対局ははじめからにする。
 * 戻した回数と種を残していなかったころの対局は、どちらも 0 として読む。
 */
export function parseMatch(saved: string | null): Match | null {
  const [name, colorName, moves = '', undos = '', seed = ''] = (saved ?? '').split(' ')
  const level = LEVELS.find((level) => level === name)
  if (!level || (colorName !== 'black' && colorName !== 'white') || !/^([a-h][1-8])*$/.test(moves)) return null
  const cells = (moves.match(/../g) ?? []).map((move) => 'abcdefgh'.indexOf(move[0]) + (Number(move[1]) - 1) * SIZE)
  const color = colorName === 'black' ? BLACK : WHITE
  const game = replay(cells)
  if (!game?.turn) return { level, color, game: createGame(), undos: 0, seed: parseCount(seed) }
  return { level, color, game, undos: parseCount(undos), seed: parseCount(seed) }
}

const parseCount = (text: string) => (/^\d{1,10}$/.test(text) ? Number(text) : 0)

/** ある強さの相手との、これまでの成績。 */
export type Record = { wins: number; losses: number; draws: number }

export function parseRecord(saved: string | null): Record {
  const match = /^(\d{1,9})-(\d{1,9})-(\d{1,9})$/.exec(saved ?? '')
  const [wins, losses, draws] = match ? match.slice(1).map(Number) : [0, 0, 0]
  return { wins, losses, draws }
}

export const formatRecord = ({ wins, losses, draws }: Record) => `${wins}-${losses}-${draws}`

/** 読み上げる成績。まだ1回も終えていなければ空にする。 */
export function describeRecord({ wins, losses, draws }: Record): string {
  if (wins + losses + draws === 0) return ''
  return `${wins}勝${losses}敗${draws > 0 ? `${draws}分け` : ''}`
}

/** 画面に出す成績。○が勝ち、×が負け、△が引き分け。まだ1回も終えていなければ空にする。 */
export function markRecord({ wins, losses, draws }: Record): string {
  if (wins + losses + draws === 0) return ''
  return `○${wins} ×${losses}${draws > 0 ? ` △${draws}` : ''}`
}
