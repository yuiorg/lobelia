import { setUpDialog } from './dialog.ts'
import type { DialogEvents } from './dialog.ts'
import { icon } from './icons.ts'
import { RECORD_COUNT, loadRecords } from './records.ts'
import type { RecordBook, Records } from './records.ts'
import { sign } from './signs.ts'

/** 難しさなどで分けた記録の1つ。分けないゲームでは、picture と name を省く。 */
export type RecordSection = {
  book: RecordBook
  /** 何の記録かを示す絵と、読み上げの名前。 */
  picture?: string
  name?: string
}

type View = {
  /** 読み上げの言い方。(score) => `${score}問` など。 */
  speak: (score: number) => string
  /** 画面での見せ方。時間なら clockTime を使う。icon() の絵も混ぜられる。なければ、数をそのまま出す。 */
  format?: (score: number) => string
}

/** 最高記録と直近の記録を、左右に並べる。記録がない所は「-」にする。 */
function describeRecords({ best, recent }: Records, { speak, format = String }: View): string {
  const slots = Array.from({ length: RECORD_COUNT }, (_, i) => i)
  const row = (mark: string, score: number | undefined) =>
    `<span class="record"><small>${mark}</small>${score === undefined ? '-' : format(score)}</span>`
  const list = (name: 'crown' | 'history', rows: string[]) => `<span class="record-list">${icon(name)}${rows.join('')}</span>`
  const bestText = best.map((score, i) => `${i + 1}位 ${speak(score)}`).join('、')
  const recentText = recent.map(speak).join('、')
  return sign(
    list('crown', slots.map((i) => row(String(i + 1), best[i]))) + list('history', slots.map((i) => row('', recent[i]))),
    `最高記録: ${bestText || 'なし'}。直近の記録: ${recentText || 'なし'}`,
  )
}

/**
 * 見出しの行の、idが records-button のボタンで、記録のダイアログを開く。
 * 記録は開くたびに読み直す。sections は、そのときに見せる記録を返す。
 */
export function setUpRecords(sections: () => readonly RecordSection[], view: View, { onOpen, onClose }: DialogEvents = {}) {
  const dialog = document.createElement('dialog')
  dialog.id = 'records'
  dialog.setAttribute('aria-labelledby', 'records-title')
  dialog.innerHTML = `<h2 id="records-title">記録</h2><div></div>
    <form method="dialog"><button aria-label="閉じる" title="閉じる">${icon('check')}</button></form>`
  document.body.append(dialog)
  const render = () => {
    dialog.querySelector('div')!.innerHTML = sections()
      .map(({ book, picture, name }) => {
        const heading = picture && name ? `<h3>${sign(picture, name)}</h3>` : ''
        return `<section>${heading}<div class="records">${describeRecords(loadRecords(book), view)}</div></section>`
      })
      .join('')
  }
  setUpDialog(document.querySelector<HTMLButtonElement>('#records-button')!, dialog, {
    onOpen: () => {
      onOpen?.()
      render()
    },
    onClose,
  })
}
