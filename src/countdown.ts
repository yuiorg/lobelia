import './countdown.css'
import acorn from './site/acorn.svg'
import button from './site/button.svg'
import clip from './site/clip.svg'
import crayon from './site/crayon.svg'
import marble from './site/marble.svg'
import star from './site/star.svg'
import { playNotes } from './sound.ts'
import type { Note } from './sound.ts'

/** 数字1つを見せる時間と、「GO!」を見せる時間（ミリ秒）。3から数えると、全部で2.8秒になる。 */
export const BEAT_MS = 700
export const GO_MS = 700

export const COUNT_NOTES: Record<'beat' | 'go', readonly Note[]> = {
  beat: [{ frequency: 523, to: 494, seconds: 0.14 }],
  go: [
    { frequency: 784, seconds: 0.1 },
    { frequency: 1047, at: 0.07, seconds: 0.35 },
  ],
}

/** クレヨンで書く順の線。数字は120×120、「GO!」は200×120の中に書く。 */
const STROKES = {
  ring: ['M58 9C92 6 112 30 111 60C110 92 88 112 58 111C28 110 8 88 10 57C12 30 34 10 72 14'],
  1: ['M47 44L63 32L63 89'],
  2: ['M42 46C44 28 77 27 77 47C77 61 54 73 41 88C54 86 67 87 80 87'],
  3: ['M42 41C50 27 77 30 76 45C75 56 64 58 56 58C67 58 80 63 78 76C75 92 48 94 40 80'],
  go: [
    'M80 44C66 24 28 30 28 62C28 92 66 98 80 78L80 64L60 64',
    'M122 31C96 31 95 91 122 91C149 91 148 31 122 31',
    'M174 30L172 70',
    'M172 90L172 91',
  ],
}

const TOYS = [star, marble, clip, acorn, button, crayon]

const path = (d: string, name = '', i = 0) => `<path class="${name}" d="${d}" pathLength="1" style="--i: ${i}" />`

/** 引き出しの中の物を、まわりへ飛び出させる。 */
function toys(amount: number, first: number, far: number) {
  return Array.from({ length: amount }, (_, i) => {
    const angle = ((i + first * 0.37) / amount) * 2 * Math.PI
    const style = `--x: ${(Math.cos(angle) * far).toFixed(1)}em; --y: ${(Math.sin(angle) * far * 0.7).toFixed(1)}em; --turn: ${i % 2 ? '' : '-'}${140 + i * 20}deg`
    return `<img src="${TOYS[(first * 2 + i) % TOYS.length]}" alt="" style="${style}" />`
  }).join('')
}

type Options = {
  /** 数え始める数。 */
  from?: 1 | 2 | 3
  /** 音を鳴らすか。途中で切り替えられるように、鳴らすたびに確かめる。 */
  sound: () => boolean
  onDone: () => void
}

/**
 * host の上に「3、2、1、GO!」を出し、終わったら onDone を呼ぶ。host は position を relative などにしておく。
 * 返した関数を呼ぶと、途中でやめて片付ける。
 */
export function countDown(host: HTMLElement, { from = 3, sound, onDone }: Options): () => void {
  const cover = document.createElement('div')
  cover.className = 'countdown'
  cover.setAttribute('aria-hidden', 'true')
  host.append(cover)
  let timer = 0

  function show(rest: number) {
    // 始める操作の直後に鳴らす1つ目だけは、止まっている音を動かせる
    if (sound()) playNotes(rest > 0 ? COUNT_NOTES.beat : COUNT_NOTES.go, rest === from)
    cover.dataset.count = rest > 0 ? String(rest) : 'go'
    cover.innerHTML =
      rest > 0
        ? `${toys(3, rest, 4.6)}<svg viewBox="0 0 120 120">${path(STROKES.ring[0], 'ring')}${path(STROKES[rest as 1 | 2 | 3][0])}</svg>`
        : `${toys(12, 0, 7)}<svg viewBox="0 0 200 120">${STROKES.go.map((d, i) => path(d, '', i)).join('')}</svg>`
    timer = window.setTimeout(
      () => {
        if (rest > 0) return show(rest - 1)
        cover.remove()
        onDone()
      },
      rest > 0 ? BEAT_MS : GO_MS,
    )
  }
  show(from)

  return () => {
    clearTimeout(timer)
    cover.remove()
  }
}
