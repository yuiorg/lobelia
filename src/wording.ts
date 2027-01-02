import './wording.css'
import { load, save } from './storage.ts'

/** easy: はじめての人にもわかる言い方。expert: 「ヒット」「コール」のような、知っている人の用語。 */
export type Wording = 'easy' | 'expert'

const CHOICES: readonly (readonly [Wording, string])[] = [
  ['easy', 'はじめての人向け'],
  ['expert', '知っている人向け'],
]

/**
 * 遊び方のダイアログの上に、言葉を選ぶボタンを出す。選んだほうは、ゲームごとに端末に残る。
 * 遊び方の説明は、<ul class="items" data-wording="easy"> と data-wording="expert" の2つを書いておくと、選んだほうだけが出る。
 * onChange では、ボタンや知らせなど、ゲームの画面の言葉を書き直す。返した関数で、今の選び方がわかる。
 */
export function setUpWording(game: string, onChange: () => void): () => Wording {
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
    button.addEventListener('click', () => {
      if (wording === value) return
      wording = value
      save(key, value)
      apply()
      onChange()
    })
    return button
  })
  group.append(...buttons)
  document.querySelector('#help h2')!.after(group)

  function apply() {
    document.documentElement.dataset.wording = wording
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(CHOICES[i][0] === wording)))
  }
  apply()
  return () => wording
}
