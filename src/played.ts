import { load, save } from './storage.ts'

/** ゲームのフォルダの名前ごとの、最後に遊んだ時刻（ミリ秒）。一覧の「記録」のページで使う。 */
const KEY = 'played-games'
/** 遊んでいる間に何度も書き込まないように、保存する間隔（ミリ秒）。 */
const SAVE_MS = 60_000

export type Played = Readonly<Record<string, number>>

/** 保存した文字列を読む。壊れていたら、読めるところだけにする。 */
export function parsePlayed(saved: string | null): Played {
  try {
    return Object.fromEntries(Object.entries(JSON.parse(saved ?? '{}') ?? {}).filter((pair): pair is [string, number] => Number.isSafeInteger(pair[1])))
  } catch {
    return {}
  }
}

export const loadPlayed = () => parsePlayed(load(KEY))

/** 開いただけでは遊んだことにせず、ゲームの画面を押すか、キーを打ったときに残す。見出しの行とダイアログの操作は数えない。 */
export function setUpPlayed(game: string) {
  let savedAt = -Infinity
  const remember = ({ target }: Event) => {
    if (target instanceof Element && target.closest('header, dialog')) return
    const now = Date.now()
    if (now - savedAt < SAVE_MS) return
    savedAt = now
    // 別のタブで遊んだゲームを消さないように、読み直してから足す
    save(KEY, JSON.stringify({ ...loadPlayed(), [game]: now }))
  }
  window.addEventListener('pointerdown', remember, true)
  window.addEventListener('keydown', (event) => {
    // Tab での移動や、Alt+← の「戻る」などは、遊ぶ操作ではない
    if (!['Tab', 'Shift', 'Control', 'Alt', 'Meta', 'Escape'].includes(event.key) && !event.altKey && !event.ctrlKey && !event.metaKey) remember(event)
  }, true)
}
