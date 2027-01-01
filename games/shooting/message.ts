import type { Message } from './draw.ts'
import { BOSS_ENTER_SECONDS } from './enemies.ts'
import type { Game } from './game.ts'

/** ready: 始める操作を待っている、ended: ゲームオーバーか全面クリアの画面 */
export type State = 'ready' | 'playing' | 'paused' | 'ended'

/** ボスを倒したあと、爆発を見せてから知らせを出すまでの秒数。 */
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

/** 画面の中央に出す知らせ。なければ null。 */
export function messageFor({ state, game, endedFor, usesTouch }: Situation): Message | null {
  const prompt = (action: string) => `${usesTouch ? 'タップ' : 'クリック'}で${action}`
  const { phase, stage, time, boss } = game
  if (state === 'ready') return { sign: 'ship', title: 'シューティング', prompt: prompt('スタート') }
  if (state === 'paused') return { sign: 'pause', title: '一時停止中', prompt: prompt('再開') }
  if (state === 'ended') {
    if (endedFor < titleDelay(game)) return null
    return phase === 'over' ? { sign: 'dizzy', title: 'ゲームオーバー' } : { sign: 'trophy', title: '全面クリア！' }
  }
  if (phase === 'cleared' && time >= AFTERGLOW_SECONDS) {
    return { sign: 'check', title: 'ボスを倒した！', note: `次は${stage + 2}面` }
  }
  if (phase === 'playing' && boss && boss.age < BOSS_ENTER_SECONDS) return { sign: 'skull', title: 'ボスが来た！' }
  return null
}
