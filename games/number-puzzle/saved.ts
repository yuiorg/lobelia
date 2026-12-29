import { SIZE } from './board.ts'
import type { Board } from './board.ts'

/** 続きから遊ぶために残すもの。continued は、2048を作ったあとも続けているか。 */
export type Game = { board: Board; score: number; continued: boolean }

/** 4だけが出続けても、4×4のマスではこれより大きい数字は作れない。 */
const MAX_VALUE = 2 ** (SIZE * SIZE + 1)

/** 盤面は、左上から順に数字を並べて残す。空きは 0 にする。 */
export function formatGame({ board, score, continued }: Game): string {
  const values = Array.from({ length: SIZE * SIZE }, () => 0)
  for (const { value, x, y } of board) values[y * SIZE + x] = value
  return JSON.stringify({ values, score, continued })
}

/** 保存した文字列をゲームに戻す。なかったり壊れていたりしたら null。 */
export function parseGame(saved: string | null): Game | null {
  try {
    const { values, score, continued } = JSON.parse(saved ?? '')
    if (!Array.isArray(values) || values.length !== SIZE * SIZE || !values.every(isValue)) return null
    if (!Number.isSafeInteger(score) || score < 0 || typeof continued !== 'boolean') return null
    const board = values
      .map((value, i) => ({ id: i + 1, value, x: i % SIZE, y: Math.floor(i / SIZE) }))
      .filter((tile) => tile.value > 0)
    return board.length > 0 ? { board, score, continued } : null
  } catch {
    return null
  }
}

/** 空きか、盤面に出る数字（2, 4, 8 …）か。 */
function isValue(value: unknown): value is number {
  return value === 0 || (typeof value === 'number' && value >= 2 && value <= MAX_VALUE && Number.isInteger(Math.log2(value)))
}
