import { setUpDialog } from './dialog.ts'
import type { DialogEvents } from './dialog.ts'

/**
 * 「遊び方」のボタンで、説明のダイアログを開く。
 * どのゲームも、ボタンのidは help-button、ダイアログのidは help にそろえる。
 * 開いている間に進んでは困るゲームは、onOpen で止める。
 */
export function setUpHelp(events?: DialogEvents) {
  setUpDialog(document.querySelector('#help-button')!, document.querySelector('#help')!, events)
}
