import { setUpDialog } from './dialog.ts'
import type { DialogEvents } from './dialog.ts'
import { icon } from './icons.ts'
import { RECORD_COUNT, loadRecords } from './records.ts'
import type { RecordBook, Records } from './records.ts'
import { sign } from './signs.ts'

/** 難しさなどで分けた記録の1つ。分けないゲームでは、name を省く。 */
export type RecordSection = {
  book: RecordBook
  /** 何の記録か。 */
  name?: string
  /** 名前の代わりに見せる絵。あれば、name は読み上げだけに使う。 */
  picture?: string
}

type View = {
  /** 読み上げの言い方。(score) => `${score}問` など。 */
  speak: (score: number) => string
  /** 画面での見せ方。時間なら clockTime を使う。icon() の絵も混ぜられる。なければ、数をそのまま出す。 */
  format?: (score: number) => string
}

const BEST_LABELS = ['1位', '2位', '3位']
/** 新しい順。どれがいちばん新しいかがわかるように、何回前かを付ける。 */
const RECENT_LABELS = ['前回', '2回前', '3回前']

/** 最高記録と直近の記録を、左右に並べる。記録がない所は「-」にする。 */
function describeRecords({ best, recent }: Records, { speak, format = String }: View): string {
  const list = (picture: string, heading: string, labels: readonly string[], scores: readonly number[]) => {
    const rows = labels.map((label, i) => {
      const score = scores[i]
      return `<span class="record"><small>${label}</small><span>${score === undefined ? '-' : format(score)}</span></span>`
    })
    return `<span class="record-list"><span class="record-heading">${picture}${heading}</span>${rows.join('')}</span>`
  }
  const read = (labels: readonly string[], scores: readonly number[]) =>
    scores.map((score, i) => `${labels[i]} ${speak(score)}`).join('、') || 'なし'
  return sign(
    list(icon('crown'), '最高', BEST_LABELS, best) + list(icon('history'), `直近${RECORD_COUNT}回`, RECENT_LABELS, recent),
    `最高記録: ${read(BEST_LABELS, best)}。直近${RECORD_COUNT}回: ${read(RECENT_LABELS, recent)}`,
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
        const heading = name ? `<h3>${picture ? sign(picture, name) : name}</h3>` : ''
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
