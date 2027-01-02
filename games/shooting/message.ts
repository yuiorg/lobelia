import type { Message } from './draw.ts'
import type { Game } from './game.ts'

/** ready: 始める操作を待っている、ended: ゲームオーバーか全面クリアの画面 */
export type State = 'ready' | 'playing' | 'paused' | 'ended'

/** 最後のボスを倒したあと、爆発を見せてから「全面クリア！」を出すまでの秒数。 */
const AFTERGLOW_SECONDS = 1.5

/** 終わってから、「全面クリア！」などの言葉を出すまでの秒数。 */
export const titleDelay = ({ phase }: Game) => (phase === 'completed' ? AFTERGLOW_SECONDS : 0)

/** 画面の中央に出す知らせ。なければ null。ボスの登場や撃破は、見ればわかるので書かない。endedFor は、終わってからの秒数。 */
export function messageFor(state: State, game: Game, endedFor: number): Message | null {
  if (state === 'paused') return { sign: 'pause' }
  if (state !== 'ended' || endedFor < titleDelay(game)) return null
  return game.phase === 'over' ? { sign: 'dizzy', title: 'ゲームオーバー' } : { sign: 'trophy', title: '全面クリア！' }
}

/** 画面の下に出す、次にする操作の案内。なければ空。waiting は、遊んでいる途中で、指が置かれるのを待っているか。 */
export function promptFor(state: State, usesTouch: boolean, waiting: boolean): string {
  if (state === 'paused') return usesTouch ? 'ここをタップして再開' : 'クリックかスペースキーで再開'
  // 指では、動かすとそのまま始まる
  if (state === 'ready' || waiting) return usesTouch ? '指で上下左右に動かす' : 'クリックかスペースキーで開始'
  return ''
}
