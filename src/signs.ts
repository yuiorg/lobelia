import { icon } from './icons.ts'
import type { Icon } from './icons.ts'

/**
 * 画面には絵と数字で見せ、同じことを、画面を読み上げる人のために文でも持たせる。
 * picture は icon() と数字を並べた HTML、text は読み上げる文。
 */
export const sign = (picture: string, text: string) =>
  `<span class="sign" aria-hidden="true">${picture}</span><span class="spoken">${text}</span>`

/** 同じことを何度書いても、変わったときだけ画面を直す。 */
export function showSign(element: HTMLElement, picture: string, text: string) {
  const html = picture + text
  if (shown.get(element) === html) return
  shown.set(element, html)
  element.innerHTML = text === '' ? '' : sign(picture, text)
}
const shown = new WeakMap<HTMLElement, string>()

/** 絵だけのボタンにする。name は読み上げの名前で、マウスを重ねたときにも出る。 */
export function showButton(button: HTMLElement, picture: string, name: string) {
  button.innerHTML = picture
  button.setAttribute('aria-label', name)
  button.title = name
}

/** 音のボタンを、今の設定に合わせる。 */
export function showSound(button: HTMLElement, on: boolean) {
  showButton(button, icon(on ? 'sound' : 'mute'), on ? '音 オン' : '音 オフ')
  button.setAttribute('aria-pressed', String(on))
}

/** index.html で data-icon="名前 名前" と書いた場所に、絵を入れる。 */
export function fillIcons() {
  for (const element of document.querySelectorAll<HTMLElement>('[data-icon]')) {
    element.insertAdjacentHTML('afterbegin', element.dataset.icon!.split(' ').map((name) => icon(name as Icon)).join(''))
    const label = element.getAttribute('aria-label')
    if (label) element.title = label
  }
}
