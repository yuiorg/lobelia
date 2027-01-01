import type { Board, Size } from './board.ts'

/**
 * 続きから遊ぶために残すもの。continued は、目指す数字を作ったあとも続けているか。
 * before は、始めたときの最高得点。これを残す前に始めたゲームにはない。
 */
export type Game = { board: Board; score: number; continued: boolean; before?: number }

/** 盤面は、左上から順に数字を並べて残す。空きは 0 にする。 */
export function formatGame({ board, score, continued, before }: Game): string {
  const { size, tiles } = board
  const values = Array.from({ length: size * size }, () => 0)
  for (const { value, x, y } of tiles) values[y * size + x] = value
  return JSON.stringify({ values, score, continued, before })
}

/** 保存した文字列を、大きさが size のゲームに戻す。なかったり壊れていたりしたら null。 */
export function parseGame(saved: string | null, size: Size): Game | null {
  try {
    const { values, score, continued, before } = JSON.parse(saved ?? '')
    const cells = size * size
    // 4だけが出続けても、これより大きい数字は作れない
    const max = 2 ** (cells + 1)
    if (!Array.isArray(values) || values.length !== cells || !values.every((value) => isValue(value, max))) return null
    if (!Number.isSafeInteger(score) || score < 0 || typeof continued !== 'boolean') return null
    const tiles = values
      .map((value, i) => ({ id: i + 1, value, x: i % size, y: Math.floor(i / size) }))
      .filter((tile) => tile.value > 0)
    return tiles.length > 0 ? { board: { size, tiles }, score, continued, ...(Number.isSafeInteger(before) && { before }) } : null
  } catch {
    return null
  }
}

/** 空きか、盤面に出る数字（2, 4, 8 …）か。 */
function isValue(value: unknown, max: number): value is number {
  return value === 0 || (typeof value === 'number' && value >= 2 && value <= max && Number.isInteger(Math.log2(value)))
}
