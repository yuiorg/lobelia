import type { Face } from './faces.ts'

/** 明るさもそろわないように選び、色の見分けにくい人にも違いが残るようにする。 */
const COLORS = ['#e8594a', '#f5c02e', '#2e9e6b', '#7cc8f2', '#a084e8', '#b57b4a']

/** 体。(0, 0) が顔の中央で、どれも縦横 76 ほどに収める。top は頭のてっぺんの高さ。 */
const BODIES: readonly { d: string; top: number }[] = [
  { d: 'M0-25a30 30 0 1 0 .01 0z', top: -25 },
  { d: 'M0-28a19 19 0 0 1 19 19V26a10 10 0 0 1-10 10H-9a10 10 0 0 1-10-10V-9A19 19 0 0 1 0-28z', top: -28 },
  { d: 'M-25-21H25a6 6 0 0 1 6 6V29a6 6 0 0 1-6 6H-25a6 6 0 0 1-6-6V-15a6 6 0 0 1 6-6z', top: -24 },
  { d: 'M-7-25Q0-33 7-25L35 27Q37 35 28 35H-28Q-37 35-35 27z', top: -28 },
  { d: 'M0-26C18-26 26-12 26 4V36L17 28 9 36 0 28-9 36-17 28-26 36V4C-26-12-18-26 0-26z', top: -26 },
  { d: 'M-12-20A14 14 0 0 1 12-20A14 14 0 0 1 28-2A14 14 0 0 1 24 22A14 14 0 0 1 4 33A13 13 0 0 1-20 27A14 14 0 0 1-30 4A14 14 0 0 1-12-20z', top: -25 },
]

const INK = '#22304a'
const ball = (x: number, y: number, r: number) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke="${INK}" stroke-width="2"/><circle cx="${x}" cy="${y + 1}" r="${r * 0.5}" fill="${INK}"/>`
const stroke = (d: string, color = INK, width = 3) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}"/>`
const shape = (d: string, color: string) => `<path d="${d}" fill="${color}" stroke="${INK}" stroke-width="2.5"/>`

const EYES = [
  ball(0, -3, 12),
  ball(-9, -3, 7) + ball(9, -3, 7),
  ball(0, -8, 5.5) + ball(-9, 3, 5.5) + ball(9, 3, 5.5),
  stroke('M-15-3q5 6 10 0M5-3q5 6 10 0', INK, 3.5),
]

/** 頭のてっぺんを (0, 0) にして描く。体より後ろに置くものは、根元が体に隠れる。 */
const HATS: readonly { behind: boolean; svg: (color: string) => string }[] = [
  { behind: true, svg: () => shape('M-15 8Q-24-4-19-17Q-10-10-5 3zM15 8Q24-4 19-17Q10-10 5 3z', '#fff3d6') },
  { behind: true, svg: (color) => shape('M-20 12L-19-13-3 1zM20 12L19-13 3 1z', color) },
  { behind: false, svg: () => shape('M-11 2V-17H11V2zM-19 1H19V6H-19z', '#34435f') },
  { behind: true, svg: () => `${stroke('M0 4V-11')}<circle cx="0" cy="-14" r="5.5" fill="#ff8fb3" stroke="${INK}" stroke-width="2.5"/>` },
  { behind: true, svg: () => `${stroke('M0 4V-6')}${shape('M0-5Q-3-17-18-15Q-15-3 0-5zM0-5Q3-17 18-15Q15-3 0-5z', '#8fd14f')}` },
  { behind: false, svg: () => `${shape('M0 0L-17-9V9zM0 0L17-9V9z', '#ff6fa8')}<circle cx="0" cy="0" r="4.5" fill="#fff" stroke="${INK}" stroke-width="2.5"/>` },
]

/** ひとりの絵。見た目の名前は、置く側のボタンに付ける。 */
export function drawFace({ body, eyes, hat, color }: Face): string {
  const { d, top } = BODIES[body]
  const { behind, svg } = HATS[hat]
  const head = `<g transform="translate(0 ${top})">${svg(COLORS[color])}</g>`
  return `<svg viewBox="-42 -50 84 92" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${behind ? head : ''}<path d="${d}" fill="${COLORS[color]}" stroke="${INK}" stroke-width="2.5"/>${EYES[eyes]}${stroke('M-6 15q6 6 12 0')}${behind ? '' : head}</svg>`
}
