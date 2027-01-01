import { setUpDialog } from './dialog.ts'
import { icon } from './icons.ts'
import { showButton, sign } from './signs.ts'

/** 「使うと、この回は最高記録に載らない」の絵。ジョーカーを使う前に、必ず見せる。picture を渡すと、効果の絵も並べる。 */
export const jokerNote = (picture = '') => sign(`${icon('joker')}→${picture}${icon('noCrown')}`, '使うと、この回は最高記録に載りません')

/**
 * ジョーカーのボタンを押すと、最高記録に載らないことを見せて、使うかを確かめる。使うと決めたら onUse を呼ぶ。
 * ボタンのidは joker にそろえる。使えるときだけ押せるように、ゲームが button.disabled を変える。
 * effect は読み上げで伝える効果（「もう一度ゆっくり見る」など）、picture はその効果の絵。
 */
export function setUpJoker({ effect, picture, onUse }: { effect: string; picture: string; onUse: () => void }) {
  const button = document.querySelector<HTMLButtonElement>('#joker')!
  const dialog = document.createElement('dialog')
  dialog.id = 'joker-dialog'
  dialog.setAttribute('aria-label', 'ジョーカー')
  dialog.innerHTML = `
    <p class="joker-effect">${sign(`${icon('joker')}→${picture}`, `ジョーカーで、${effect}`)}</p>
    <p class="joker-note">${jokerNote()}</p>
    <form method="dialog"><button value="use"></button><button value="cancel"></button></form>`
  const [use, cancel] = dialog.querySelectorAll('button')
  showButton(button, icon('joker'), `ジョーカー: ${effect}`)
  showButton(use, icon('check'), 'ジョーカーを使う')
  showButton(cancel, icon('close'), 'やめる')
  document.body.append(dialog)
  setUpDialog(button, dialog, {
    // 前に選んだ答えが残っていると、Escキーで閉じたときにも使ったことになる
    onOpen: () => (dialog.returnValue = ''),
    onClose: () => dialog.returnValue === 'use' && onUse(),
  })
}
