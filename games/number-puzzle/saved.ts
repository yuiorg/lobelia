import type { Direction } from '../../src/swipe.ts'
import { isDateKey } from '../../src/records.ts'
import type { Board, Size } from './board.ts'
import { play } from './game.ts'
import type { Game } from './game.ts'

const LETTERS: Record<Direction, string> = { up: 'u', down: 'd', left: 'l', right: 'r' }
const DIRECTIONS = new Map(Object.entries(LETTERS).map(([direction, letter]) => [letter, direction as Direction]))

/** 盤面は、左上から順に数字を並べて残す。空きは 0 にする。 */
function toValues({ size, tiles }: Board): number[] {
  const values = Array.from({ length: size * size }, () => 0)
  for (const { value, x, y } of tiles) values[y * size + x] = value
  return values
}

/**
 * 続きから遊ぶために、今の盤面と、戻すための最初の盤面と動かした向きを残す。
 * 途中の盤面は、最初から動かし直せば同じものになるので、残さない。
 */
export function formatGame({ board, score, continued, before, seed, history, undos, endedOn }: Game): string {
  const first = history[0]
  return JSON.stringify({
    values: toValues(board),
    score,
    continued,
    before,
    seed,
    undos,
    endedOn,
    ...(first && {
      start: { values: toValues(first.board), score: first.score },
      moves: history.map(({ direction }) => LETTERS[direction]).join(''),
    }),
  })
}

/** 保存した文字列を、大きさが size のゲームに戻す。なかったり壊れていたりしたら null。 */
export function parseGame(saved: string | null, size: Size): Game | null {
  try {
    const { values, score, continued, before, seed, undos, endedOn, start, moves } = JSON.parse(saved ?? '')
    const board = parseBoard(values, size)
    if (!board || !isCount(score) || typeof continued !== 'boolean') return null
    const rest = {
      continued,
      ...(Number.isSafeInteger(before) && { before }),
      // 戻せるようになる前に始めたゲームには、種がない。開き直しても同じ数字が出るように、得点から決める
      seed: isCount(seed) ? seed : score,
      undos: isCount(undos) ? undos : 0,
      ...(isDateKey(endedOn) && { endedOn }),
    }
    return replay({ ...rest, history: [] }, start, moves, values, score, size) ?? { ...rest, board, score, history: [] }
  } catch {
    return null
  }
}

/** 最初の盤面から動かし直す。今の盤面と合わなければ、戻せないだけで続きは遊べるように、null を返す。 */
function replay(
  rest: Omit<Game, 'board' | 'score'>,
  start: { values?: unknown; score?: unknown } | undefined,
  moves: unknown,
  values: readonly number[],
  score: number,
  size: Size,
): Game | null {
  const board = parseBoard(start?.values, size)
  if (!board || !isCount(start?.score) || typeof moves !== 'string') return null
  let game: Game = { ...rest, board, score: start.score }
  for (const letter of moves) {
    const direction = DIRECTIONS.get(letter)
    const played = direction && play(game, direction)
    if (!played) return null
    game = played.game
  }
  return game.score === score && toValues(game.board).every((value, i) => value === values[i]) ? game : null
}

function parseBoard(values: unknown, size: Size): Board | null {
  const cells = size * size
  // 4だけが出続けても、これより大きい数字は作れない
  const max = 2 ** (cells + 1)
  if (!Array.isArray(values) || values.length !== cells || !values.every((value) => isValue(value, max))) return null
  const tiles = values
    .map((value, i) => ({ id: i + 1, value, x: i % size, y: Math.floor(i / size) }))
    .filter((tile) => tile.value > 0)
  return tiles.length > 0 ? { size, tiles } : null
}

const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0

/** 空きか、盤面に出る数字（2, 4, 8 …）か。 */
function isValue(value: unknown, max: number): value is number {
  return value === 0 || (typeof value === 'number' && value >= 2 && value <= max && Number.isInteger(Math.log2(value)))
}
