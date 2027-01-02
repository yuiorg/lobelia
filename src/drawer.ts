import { save } from './storage.ts'

/** この長さ（px）を超えて動かしたら、引き出しを開け閉めする。 */
const ENOUGH = 40

/** 一覧の引き出しの開け閉め。開けておいたかを読むのは index.html。更新情報のページには引き出しがない。 */
export function setUpDrawer() {
  const front = document.querySelector<HTMLButtonElement>('.front')
  if (!front) return
  const root = document.documentElement
  const drawer = document.querySelector<HTMLElement>('.drawer')!
  const isOpen = () => root.classList.contains('open')
  const tell = () => front.setAttribute('aria-expanded', String(isOpen()))
  const heightNow = () => drawer.getBoundingClientRect().height

  /** 今の高さから続けて動かす。動いている途中で押されても、途中まで引いていてもよい。 */
  const move = (open: boolean) => {
    const from = heightNow()
    drawer.getAnimations().forEach((animation) => animation.cancel())
    drawer.style.height = ''
    root.classList.remove('pulling')
    root.classList.toggle('open', open)
    save('drawer', open ? 'open' : 'closed')
    tell()
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    drawer.animate(
      { height: [`${from}px`, `${heightNow()}px`] },
      { duration: 450, easing: 'cubic-bezier(0.3, 0.1, 0.2, 1)' },
    )
  }

  tell()
  front.addEventListener('click', () => move(!isOpen()))

  // ---- スワイプ。一覧のスクロールを取らないように、指を見るのは手前の板と、閉まっているときだけ見える床に限る ----

  let scrolledAt = -Infinity
  addEventListener('scroll', () => (scrolledAt = performance.now()), { passive: true })

  /** 指を置いた場所。スワイプとして見ないときは null。 */
  let start: { x: number; y: number; height: number } | null = null
  let pulling = false

  /** 開いているときは、一覧を下まで見終わって止まったあと、取っ手か札をつかんだときだけ閉められる。 */
  const canClose = ({ clientX }: Touch) => {
    const { left, width } = front.getBoundingClientRect()
    return (
      Math.abs(clientX - left - width / 2) < 64 &&
      scrollY + innerHeight > root.scrollHeight - 8 &&
      performance.now() - scrolledAt > 300
    )
  }

  const onStart = ({ touches }: TouchEvent) => {
    if (pulling) move(false)
    pulling = false
    start = null
    if (touches.length > 1 || !(isOpen() ? canClose(touches[0]) : scrollY <= 0)) return
    start = { x: touches[0].clientX, y: touches[0].clientY, height: heightNow() }
  }

  const onMove = (event: TouchEvent) => {
    if (!start) return
    const down = event.touches[0].clientY - start.y
    if (!pulling) {
      const across = Math.abs(event.touches[0].clientX - start.x)
      if (!down && !across) return
      // 横の動き、逆向きの動き、もう始まっているスクロールには、手を出さない
      if (Math.abs(down) <= across || down > 0 === isOpen() || !event.cancelable) {
        start = null
        return
      }
    }
    event.preventDefault()
    if (isOpen()) {
      if (-down < ENOUGH) return
      start = null
      move(false)
      return
    }
    if (!pulling) {
      pulling = true
      drawer.getAnimations().forEach((animation) => animation.cancel())
      root.classList.add('pulling')
    }
    const full = drawer.firstElementChild!.getBoundingClientRect().height
    drawer.style.height = `${Math.min(Math.max(start.height + down, 0), full)}px`
  }

  const onEnd = ({ type, changedTouches }: TouchEvent) => {
    if (pulling && start) move(type === 'touchend' && changedTouches[0].clientY - start.y >= ENOUGH)
    pulling = false
    start = null
  }

  for (const place of [front, document.querySelector<HTMLElement>('.under')!]) {
    place.addEventListener('touchstart', onStart, { passive: true })
    place.addEventListener('touchmove', onMove, { passive: false })
    place.addEventListener('touchend', onEnd)
    place.addEventListener('touchcancel', onEnd)
  }
}
