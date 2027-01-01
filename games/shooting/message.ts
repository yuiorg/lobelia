import type { Message } from './draw.ts'
import { BOSS_ENTER_SECONDS } from './enemies.ts'
import { BONUS_PER_LIFE } from './game.ts'
import type { Game } from './game.ts'

/** ready: 始める操作を待っている、ended: ゲームオーバーか全面クリアの画面 */
export type State = 'ready' | 'playing' | 'paused' | 'ended'

/** ボスを倒したあと、爆発を見せてから知らせを出すまでの秒数。 */
const AFTERGLOW_SECONDS = 1.5

/** 終わってから、結果を出すまでの秒数。 */
export const resultDelay = ({ phase }: Game) => (phase === 'completed' ? AFTERGLOW_SECONDS : 0)

type Situation = {
  state: State
  game: Game
  /** 終わってからの秒数。 */
  endedFor: number
  best: number
  isNewBest: boolean
  usesTouch: boolean
}

/** 画面の中央に出す知らせ。なければ null。 */
export function messageFor({ state, game, endedFor, best, isNewBest, usesTouch }: Situation): Message | null {
  const prompt = (action: string) => `${usesTouch ? 'タップ' : 'クリック'}で${action}`
  const { phase, stage, time, score, lives, boss } = game
  if (state === 'ready') return { sign: 'ship', title: 'シューティング', prompt: prompt('スタート') }
  if (state === 'paused') return { sign: 'pause', title: '一時停止中', prompt: prompt('再開') }
  if (state === 'ended') {
    if (endedFor < resultDelay(game)) return null
    const result = { score, newBest: isNewBest ? best : undefined, prompt: prompt('もう一度') }
    if (phase === 'over') return { sign: 'dizzy', title: 'ゲームオーバー', ...result }
    return { sign: 'trophy', title: '全面クリア！', bonus: { lives, points: BONUS_PER_LIFE * lives }, ...result }
  }
  if (phase === 'cleared' && time >= AFTERGLOW_SECONDS) {
    return { sign: 'check', title: 'ボスを倒した！', note: `次は${stage + 2}面` }
  }
  if (phase === 'playing' && boss && boss.age < BOSS_ENTER_SECONDS) return { sign: 'skull', title: 'ボスが来た！' }
  return null
}
