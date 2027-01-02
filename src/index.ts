import { setUpChosen } from './chosen.ts'
import { setUpDrawer } from './drawer.ts'
import { load, save } from './storage.ts'

setUpChosen([...document.querySelectorAll<HTMLAnchorElement>('li a, .desk a')])
setUpDrawer()

// ---- 床に置いてある物。押すと、物ごとに少し動く。動きは index.css ----

for (const thing of document.querySelectorAll('.under i')) {
  thing.addEventListener('click', () => thing.classList.add('poked'))
  thing.addEventListener('animationend', () => thing.classList.remove('poked'))
}

// ---- お気に入り。開いたときに上へ移すのは index.html ----

const list = document.querySelector('ul')!
const hearts = [...document.querySelectorAll<HTMLButtonElement>('.favorite')]
const isFavorite = (heart: HTMLButtonElement) => heart.getAttribute('aria-pressed') === 'true'
/** 並べる順番。お気に入りが先で、その中ではもとの順番。 */
const placeOf = (heart: HTMLButtonElement) => Number(heart.dataset.order) + (isFavorite(heart) ? 0 : hearts.length)

/** 一覧から外れているゲームの印。一覧に戻ったときのために、消さずに残す。 */
function readAway(): unknown[] {
  try {
    const saved: unknown = JSON.parse(load('favorite-games') ?? '[]')
    return Array.isArray(saved) ? saved.filter((game) => !hearts.some(({ dataset }) => dataset.game === game)) : []
  } catch {
    return []
  }
}

for (const heart of hearts) {
  heart.addEventListener('click', () => {
    heart.setAttribute('aria-pressed', String(!isFavorite(heart)))
    save('favorite-games', JSON.stringify([...hearts.filter(isFavorite).map(({ dataset }) => dataset.game), ...readAway()]))
    slide(heart.parentElement!, () => {
      list.append(...hearts.toSorted((a, b) => placeOf(a) - placeOf(b)).map(({ parentElement }) => parentElement!))
      // 移すとフォーカスが外れるので、戻す。画面は動かさない
      heart.focus({ preventScroll: true })
    })
  })
}

/** 並べ替えを、前の場所から動いて見えるようにする。moved は、ほかの上を通る。 */
function slide(moved: HTMLElement, arrange: () => void) {
  const items = [...list.children] as HTMLElement[]
  const before = items.map((item) => item.getBoundingClientRect())
  arrange()
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const moves = items.map((item, i) => {
    const after = item.getBoundingClientRect()
    const from = `${before[i].x - after.x}px ${before[i].y - after.y}px`
    const zIndex = item === moved ? 2 : 1
    return item.animate(
      { translate: [from, '0px 0px'], zIndex: [zIndex, zIndex] },
      { duration: 450, easing: 'cubic-bezier(0.3, 0, 0.2, 1)', composite: 'add' },
    ).finished
  })
  // 動いている間は、続けて押した指が別のゲームに当たらないようにする
  list.classList.add('moving')
  Promise.allSettled(moves).then(() => list.classList.remove('moving'))
}
