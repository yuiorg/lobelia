import './wording.css'
import { load, save } from './storage.ts'

/** easy: はじめての人にもわかる言い方。expert: 「ヒット」「コール」のような、知っている人の用語。 */
export type Wording = 'easy' | 'expert'

const CHOICES: readonly (readonly [Wording, string])[] = [
  ['easy', 'やさしい言葉'],
  ['expert', '専門用語'],
]

/**
 * 遊び方のダイアログの上と、screen に渡したゲームの画面の場所に、言葉を切り替えるボタンを出す。
 * 選んだほうは、ゲームごとに端末に残る。
 * 遊び方の説明は、<ul class="items" data-wording="easy"> と data-wording="expert" の2つを書いておくと、選んだほうだけが出る。
 * onChange では、ボタンや知らせなど、ゲームの画面の言葉を書き直す。返した関数で、今の選び方がわかる。
 */
export function setUpWording(game: string, onChange: () => void, screen?: HTMLElement): () => Wording {
  const key = `${game}-wording`
  let wording: Wording = load(key) === 'expert' ? 'expert' : 'easy'

  const group = document.createElement('div')
  group.className = 'wording'
  group.setAttribute('role', 'group')
  group.setAttribute('aria-label', '言葉の選び方')
  const buttons = CHOICES.map(([value, label]) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = label
    button.addEventListener('click', () => choose(value))
    return button
  })
  group.append(...buttons)
  document.querySelector('#help h2')!.after(group)

  // 画面のほうは、どこを押しても切り替わる1つのボタンにして、押しやすくする
  const toggle = document.createElement('button')
  toggle.type = 'button'
  toggle.className = 'wording-switch'
  toggle.setAttribute('role', 'switch')
  toggle.setAttribute('aria-label', '専門用語で表示')
  toggle.innerHTML = '<small>表示</small><span>やさしい</span><span>専門用語</span>'
  toggle.addEventListener('click', () => {
    choose(wording === 'easy' ? 'expert' : 'easy')
    // 画面を書き直すと、次に押すボタンへ焦点が移ることがあるので、戻す
    toggle.focus({ preventScroll: true })
  })
  screen?.append(toggle)

  function choose(value: Wording) {
    if (wording === value) return
    wording = value
    save(key, value)
    apply()
    onChange()
  }

  function apply() {
    document.documentElement.dataset.wording = wording
    toggle.setAttribute('aria-checked', String(wording === 'expert'))
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(CHOICES[i][0] === wording)))
  }
  apply()
  return () => wording
}
