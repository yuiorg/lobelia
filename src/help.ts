import { setUpDialog } from './dialog.ts'
import type { DialogEvents } from './dialog.ts'
import { setUpPlayed } from './played.ts'
import { load, save } from './storage.ts'

/**
 * 「遊び方」のボタンで、説明のダイアログを開く。
 * どのゲームも、ボタンのidは help-button、ダイアログのidは help にそろえる。
 * 開いている間に進んでは困るゲームは、onOpen で止める。
 *
 * まだ見ていないときと、前に見たあとで中身が変わったときは、ボタンに未読の印を付ける。
 * 中身の目印（data-versions）は、ビルドのときに gameList.ts が付ける。
 */
export function setUpHelp({ onOpen, onClose }: DialogEvents = {}) {
  const button = document.querySelector<HTMLButtonElement>('#help-button')!
  const dialog = document.querySelector<HTMLDialogElement>('#help')!
  const [mouse, touch] = dialog.dataset.versions!.split(' ')
  // base.css で説明を出し分けている条件と同じ
  const version = window.matchMedia('(hover: none) and (pointer: coarse)').matches ? touch : mouse
  const key = `${dialog.dataset.game}-help-seen`

  function showUnread(unread: boolean) {
    button.classList.toggle('unread', unread)
    if (unread) button.setAttribute('aria-description', '未読')
    else button.removeAttribute('aria-description')
  }
  showUnread(load(key) !== version)
  // 遊び方はどのゲームにもあるので、遊んだことを残す用意もここで済ませる
  setUpPlayed(dialog.dataset.game!)

  setUpDialog(button, dialog, {
    onOpen() {
      showUnread(false)
      save(key, version)
      onOpen?.()
    },
    onClose,
  })
}
