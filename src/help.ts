/**
 * 「遊び方」のボタンで、説明のダイアログを開く。
 * どのゲームも、ボタンのidは help-button、ダイアログのidは help にそろえる。
 * 開いている間に進んでは困るゲームは、onOpen で止める。
 */
export function setUpHelp({ onOpen, onClose }: { onOpen?: () => void; onClose?: () => void } = {}) {
  const button = document.querySelector<HTMLButtonElement>('#help-button')!
  const dialog = document.querySelector<HTMLDialogElement>('#help')!

  function open() {
    if (dialog.open) return
    onOpen?.()
    dialog.showModal()
  }

  button.addEventListener('click', (event) => {
    // 指やマウスで開いたときは、閉じたあとにボタンへ焦点を戻さず、キーをゲームの操作に使えるようにする
    if (event.detail > 0) button.blur()
    open()
  })
  // スワイプの直後のタップでは click が届かないことがあるので、指では離したときに開く
  button.addEventListener('touchend', (event) => {
    const { clientX, clientY } = event.changedTouches[0]
    // 押したまま外へ出てから離したら、やめたとみなす
    if (!event.cancelable || document.elementFromPoint(clientX, clientY) !== button) return
    // このあとの click が、開いたダイアログの中に届かないようにする
    event.preventDefault()
    open()
  })

  // 開いている間のキーと指の操作が、後ろのゲームに届かないようにする。離す操作は、押したままにならないように通す
  for (const type of ['keydown', 'pointerdown', 'pointermove'] as const) {
    window.addEventListener(type, (event) => dialog.open && event.stopPropagation(), true)
  }
  // Enterキーを押し続けたときに、開いたり閉じたりしないようにする
  dialog.addEventListener('keydown', (event) => event.repeat && event.key === 'Enter' && event.preventDefault())
  dialog.addEventListener('click', (event) => {
    // 中の余白を押しても target はダイアログになるので、枠の外を押したかは位置で確かめる
    const { left, right, top, bottom } = dialog.getBoundingClientRect()
    const { clientX: x, clientY: y } = event
    if (event.target === dialog && (x < left || x > right || y < top || y > bottom)) dialog.close()
  })
  dialog.addEventListener('close', () => onClose?.())
}
