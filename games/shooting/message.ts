import type { Message } from './draw.ts'
import type { Game } from './game.ts'

/** ready: 始める操作を待っている、ended: ゲームオーバーか全面クリアの画面 */
export type State = 'ready' | 'playing' | 'paused' | 'ended'

/** 最後のボスを倒したあと、爆発を見せてから「全面クリア！」を出すまでの秒数。 */
const AFTERGLOW_SECONDS = 1.5

/** 終わってから、「全面クリア！」などの言葉を出すまでの秒数。 */
export const titleDelay = ({ phase }: Game) => (phase === 'completed' ? AFTERGLOW_SECONDS : 0)

type Situation = {
  state: State
  game: Game
  /** 終わってからの秒数。 */
  endedFor: number
  usesTouch: boolean
}

/** 画面の中央に出す知らせ。なければ null。ボスの登場や撃破は、見ればわかるので書かない。 */
export function messageFor({ state, game, endedFor, usesTouch }: Situation): Message | null {
  const prompt = (action: string) => `${usesTouch ? 'タップ' : 'クリック'}で${action}`
  if (state === 'ready') return { sign: 'ship', title: 'シューティング', prompt: prompt('スタート') }
  if (state === 'paused') return { sign: 'pause', title: '一時停止中', prompt: prompt('再開') }
  if (state === 'ended') {
    if (endedFor < titleDelay(game)) return null
    return game.phase === 'over' ? { sign: 'dizzy', title: 'ゲームオーバー' } : { sign: 'trophy', title: '全面クリア！' }
  }
  return null
}
