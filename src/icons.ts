/** 絵を作る1つの線か面。色は、置いた場所の文字の色になる。 */
type Shape = {
  d: string
  /** 中を塗るか。 */
  fill?: boolean
  /** 線の太さ。塗るだけなら 0 にする。 */
  width?: number
  /** 薄く見せるか。 */
  faint?: boolean
  /** 塗った面の上に、白で描くか。 */
  white?: boolean
}

const line = (d: string, width = 2): Shape => ({ d, width })
const area = (d: string): Shape => ({ d, fill: true, width: 0 })
/** 角を少し丸くして塗る。 */
const soft = (d: string): Shape => ({ d, fill: true, width: 2 })
const faint = (shape: Shape): Shape => ({ ...shape, faint: true })
const white = (shape: Shape): Shape => ({ ...shape, white: true })

const circle = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`
const rect = (x: number, y: number, width: number, height: number, r = 2) =>
  `M${x + r} ${y}h${width - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${height - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - width}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - height}a${r} ${r} 0 0 1 ${r} ${-r}z`
/** とがった先が count 個ある星の形。 */
const burst = (count: number, outer: number, inner: number) =>
  `M${Array.from({ length: count * 2 }, (_, i) => {
    const angle = (i * Math.PI) / count - Math.PI / 2
    const radius = i % 2 === 0 ? outer : inner
    return `${(Math.cos(angle) * radius).toFixed(2)} ${(Math.sin(angle) * radius).toFixed(2)}`
  }).join('L')}z`

const MOUSE = line(`${rect(-8, -12, 16, 24, 7.5)}M0-12V-2`)
const SPEAKER = soft('M-8-2.5h3.5L0-6.5v13l-4.5-4H-8z')
const SWORD = line('M8-9l1 5-10 10-4-4L5-8zM-6 1l6 6M-9 9l5-5')
const SHIELD = 'M0-10l9 3v7c0 5.5-4.5 9-9 10-4.5-1-9-4.5-9-10v-7z'
const CARD = rect(-7, -10, 14, 20)
const DECK = line('M-9 1v7a2 2 0 0 0 2 2H7a2 2 0 0 0 2-2V1')
const CYCLE = line('M-8-1.5A8 8 0 0 1 6-5.5M6.5-10.5v5h-5M8 1.5A8 8 0 0 1-6 5.5M-6.5 10.5v-5h5')
const CROWN = 'M-10 8L-11-6-5 0 0-9 5 0 11-6 10 8z'
const FLAME = 'M1-12C3-5 9-3 8 4C7 13-7 13-8 4C-8 0-6-2-5-5C-3-4-3-2-2-1C0-4 1-8 1-12z'

/**
 * 文字の代わりに使う絵。全部のゲームで、同じ意味には同じ絵を使う。
 * どれも (0, 0) が中央で、縦横 24 ほどの大きさ。
 */
const ICONS = {
  // ---- どのゲームにもある物 ----
  sound: [SPEAKER, line('M3.5-3a4.5 4.5 0 0 1 0 6M6-5.5a8 8 0 0 1 0 11')],
  mute: [SPEAKER, line('M4-2.5l5 5M9-2.5l-5 5')],
  help: [line('M-5-4.5a5 5 0 1 1 7.5 4.3C.5 1 0 2 0 4', 3), area(circle(0, 9, 1.9))],
  /** ゲーム一覧 */
  home: [line('M-10 0L0-9 10 0M-7-2V9H7V-2'), area('M-2.5 9V3h5v6z')],
  /** 得点 */
  star: [soft(burst(5, 11, 5))],
  /** 最高の記録 */
  crown: [soft(CROWN)],
  /** 最高の記録には載らない */
  noCrown: [faint(soft(CROWN)), line('M-11 11L11-11', 3)],
  /** 直近の記録 */
  history: [line('M-6.88-5A8.5 8.5 0 1 0 1.33-8.4', 2.4), area('M2.5-13L-4.5-8.5 2.5-4z'), line('M0-3.5V1L3.5 3')],
  /** 困ったときの助け。使った回は、最高の記録に載せない */
  joker: [
    soft('M-7 3C-7.5-2-9-3-11.5-1.5C-11-9-5-11 0-5C5-11 11-9 11.5-1.5C9-3 7.5-2 7 3z'),
    area(circle(-11.5, 1.5, 2)),
    area(circle(11.5, 1.5, 2)),
    line('M-6.5 5.5a6.5 6.5 0 0 0 13 0'),
  ],
  /** かかった時間 */
  clock: [line(`${circle(0, 0, 9.5)}M0-5.5V0l4 2.5`)],
  undo: [line('M-4-10L-10-4-4 2M-10-4H3a6.5 6.5 0 0 1 0 13H-4', 3)],
  /** もう一度 */
  retry: [line('M6.88-5A8.5 8.5 0 1 1-1.33-8.4', 3), area('M-3-14L5-8.5-3-3z')],
  /** 始める、次へ、再開 */
  play: [soft('M-6-9L9 0-6 9z')],
  pause: [area(rect(-8, -9, 6, 18)), area(rect(2, -9, 6, 18))],
  /** まとめて進める */
  fast: [soft('M-10-7L-1 0-10 7z'), soft('M1-7L10 0 1 7z')],
  back: [line('M-2-8L-10 0-2 8M-10 0H10', 3)],
  close: [line('M-7-7L7 7M7-7L-7 7', 3)],
  check: [line('M-8 0L-2 6 8-6', 4)],
  trophy: [
    line('M-6-9a4 4 0 1 0 1 8M6-9a4 4 0 1 1-1 8'),
    area('M-7-11H7C7-1 4 2 0 3C-4 2-7-1-7-11z'),
    area('M-1.5 2h3v6h-3z'),
    area(rect(-6, 7, 12, 4, 1.5)),
  ],
  /** 目を回した顔。負け、終わり */
  dizzy: [area(circle(0, 0, 11)), white(line('M-6-4.5l4 4M-2-4.5l-4 4M2-4.5l4 4M6-4.5l-4 4M-3.5 6.5Q0 2.5 3.5 6.5', 1.6))],
  person: [area(circle(0, -5, 5)), area('M-9 11a9 9 0 0 1 18 0z')],
  robot: [line(`${rect(-9, -5, 18, 14, 3)}M0-5v-4M-4 5.5h8`), area(circle(-4, 0.5, 1.8)), area(circle(4, 0.5, 1.8)), area(circle(0, -10, 1.8))],
  /** 相手が考えている */
  dots: [area(circle(-8, 0, 2.4)), area(circle(0, 0, 2.4)), area(circle(8, 0, 2.4))],
  eye: [line('M-11 0Q0-14 11 0Q0 14-11 0z'), area(circle(0, 0, 3.5))],
  cards: [line('M-4-9.5H8a2 2 0 0 1 2 2V6'), line(rect(-10, -6, 15, 16))],

  // ---- 操作 ----
  // 手や指の形は、意図しない身ぶりに見えることがあるので使わない。触れる場所を点で表す
  /** 触れた点と、広がる波 */
  tap: [area(circle(0, 0, 4.5)), line(circle(0, 0, 10))],
  /** 触れたまま左右に動かす */
  drag: [area(circle(0, 0, 4.5)), line('M-8-4.5L-12 0l4 4.5M8-4.5L12 0l-4 4.5')],
  /** フリック。触れて、上下左右にはじく */
  flick: [area(circle(0, 0, 4)), area('M0-12l4.5 4.5h-9zM0 12l4.5-4.5h-9zM-12 0l4.5-4.5v9zM12 0l-4.5-4.5v9z')],
  click: [MOUSE, area('M-8-4.5A6.5 6.5 0 0 1-1-11V-1H-8z')],
  rightClick: [MOUSE, area('M8-4.5A6.5 6.5 0 0 0 1-11V-1H8z')],
  /** マウスを左右に動かす */
  move: [line(`${rect(-6.4, -9.6, 12.8, 19.2, 6)}M0-9.6v8`), line('M-12-4l-4 4 4 4M12-4l4 4-4 4')],
  /** 上下左右 */
  arrows: [line('M0-11V11M-11 0H11M-3-8L0-11 3-8M-3 8L0 11 3 8M-8-3L-11 0-8 3M8-3L11 0 8 3')],
  /** 発射 */
  up: [line('M-7-3L0-10 7-3M0-10V10', 3)],

  // ---- ブロック崩し ----
  flame: [area(FLAME)],
  wide: [line('M-7-4L-11 0-7 4M-11 0H11M7-4L11 0 7 4')],
  multi: [area(circle(-9, 0, 3.5)), area(circle(0, 0, 3.5)), area(circle(9, 0, 3.5))],
  blast: [area(circle(-3, 2, 4.5)), line('M0-1l2.5-2M6-5.5V-6M7.5-3h.8M7.5-5l.6-.6')],
  floor: [line('M-11 6.5H11', 2.6), line('M0 2V-7M-4-3.5L0-7.5 4-3.5')],
  life: [area('M0 6C-11-1-5-9 0-3C5-9 11-1 0 6z')],

  // ---- マインスイーパー ----
  flag: [line('M-5-10V10M-9 10h8'), soft('M-4-9L8-4.5-4 0z')],
  mine: [line('M0-11V11M-11 0H11M-7.5-7.5l15 15M7.5-7.5l-15 15'), area(circle(0, 0, 7)), white(area(circle(-2.5, -2.5, 1.8)))],
  boom: [soft(burst(9, 11, 6))],

  // ---- ソリティアと荷物運びパズル ----
  card: [line(CARD)],
  card3: [line('M-5-6.5V-9a1.5 1.5 0 0 1 1.5-1.5h12A1.5 1.5 0 0 1 10-9V5M-8-3v-2.5A1.5 1.5 0 0 1-6.5-7h12A1.5 1.5 0 0 1 7-5.5V8'), line(rect(-11, -3.5, 14, 14, 1.5))],
  /** カードを動かした数 */
  moves: [faint(area(rect(-13, -6, 8, 12, 1.5))), area(rect(5, -6, 8, 12, 1.5)), line('M-3 0H2.5M0-3L2.8 0 0 3')],
  /** 歩いた数 */
  steps: [area('M-5-7c3 0 4 3 3 7h-6c-1-4 0-7 3-7z'), area(circle(-5, 5, 2.6)), area('M5-11c3 0 4 3 3 7H2c-1-4 0-7 3-7z'), area(circle(5, 1, 2.6))],
  /** 面を選ぶ */
  grid: [-10, -3, 4].flatMap((y) => [-10, -3, 4].map((x) => area(rect(x, y, 5.5, 5.5, 1.2)))),

  // ---- リバーシ ----
  /** 1回とばす */
  pass: [line('M-10 3C-8-10 5-10 9-1M10-8V0H2', 2.6), area(circle(0, 7, 3.6))],

  // ---- シューティング ----
  ship: [soft('M0-10L2.6-3 9 4.7V7.4L2.6 5.8 0 8.4-2.6 5.8-9 7.4V4.7L-2.6-3z')],
  bomb: [area(circle(-1.5, 3, 7.5)), line('M3-3l3-3.5'), area('M7.5-12l1.2 3 3.3.5-2.6 2 .8 3.3-2.7-1.8-2.7 1.8.8-3.3L3-8.5l3.3-.5z')],

  // ---- デッキ構築カードゲーム ----
  sword: [SWORD],
  shield: [line(SHIELD)],
  sparkle: [line('M0-10l3 7 7 3-7 3-3 7-3-7-7-3 7-3z')],
  heart: [area('M0 10C-18-2-8-15 0-6C8-15 18-2 0 10z')],
  bolt: [soft('M2-11L-7 2H-1L-2 11 7-2H1z')],
  poison: [area('M0-12C5-5 8.5-1 8.5 3a8.5 8.5 0 0 1-17 0C-8.5-1-5-5 0-12z'), white(area(circle(-3, 3, 2))), white(area(circle(2.5, 6, 1.4)))],
  /** 力: 攻撃が強くなる */
  power: [SWORD, line('M7.5 11V4M4 7l3.5-3.5L11 7', 2.4)],
  /** 脱力: 攻撃が弱くなる */
  weak: [SWORD, line('M7.5 3v7M4 7l3.5 3.5L11 7', 2.4)],
  /** すき: 守りが割れている */
  expose: [line(SHIELD), line('M1-9L-3-2.5 3 1-1 9')],
  thorns: [line(burst(8, 11.5, 6.5)), area(circle(0, 0, 2.5))],
  /** 毎ターン */
  cycle: [CYCLE],
  /** その戦いで1回だけ */
  once: [line(circle(0, 0, 10)), line('M-3-3L1-5.5V6', 2.6)],
  /** 山札。引く */
  draw: [DECK, line('M0 5V-9M-5-4.5L0-9.5 5-4.5', 2.4)],
  /** 捨て札 */
  discard: [DECK, line('M0-10V4M-5 0L0 5 5 0', 2.4)],
  /** デッキに1枚加える */
  cardPlus: [line(CARD), line('M0-4.5v9M-4.5 0h9', 2.6)],
  cardUp: [line(CARD), line('M0 5V-5M-3.5-1.5L0-5 3.5-1.5', 2.4)],
  trash: [line('M-9-6H9M-3-6v-3.5h6V-6M-7-6l1 16H6L7-6M-2-2v8M2-2v8')],
  /** 休憩 */
  camp: [{ d: 'M.8-12C2.4-7 7-5 6.4 0C5.6 6-5.6 6-6.4 0C-6.4-3-4.8-4.5-4-7C-2.4-6-2.4-4.5-1.6-3.7C0-6 .8-9 .8-12z', fill: true, width: 0 }, line('M-10 11L10 6M10 11L-10 6', 2.6)],
  /** 番を終える */
  endTurn: [soft('M-9-8L3 0-9 8z'), line('M8.5-8V8', 3)],
  tree: [area('M0-12L8-1H4.5L10 7H-10L-4.5-1H-8z'), area('M-2 7h4v4.5h-4z')],
  cave: [area('M-11 10C-13-14 13-14 11 10H5C6-4-6-4-5 10z')],
  castle: [area('M-10 10V-10h4v3h4v-3h4v3h4v-3h4v20H3V5a3 3 0 0 0-6 0v5z')],
  skull: [area('M0-11c6 0 10 4 10 9 0 4-2 6-4 7v5H-6V5c-2-1-4-3-4-7 0-5 4-9 10-9z'), white(area(circle(-4, -1, 2.6))), white(area(circle(4, -1, 2.6))), white(line('M-2 10V6M2 10V6', 1.6))],

  // ---- すごろく ----
  dice: [line(rect(-10, -10, 20, 20, 4)), area([[-5, -5], [5, -5], [0, 0], [-5, 5], [5, 5]].map(([x, y]) => circle(x, y, 1.9)).join(''))],
  /** 1回休み */
  rest: [line('M-10-2H-1L-10 10H-1', 2.8), line('M3-10H10L3-1H10', 2.4)],
  /** 場所を入れ替わる */
  swap: [line('M-9-4H8M4-9L9-4 4 1M9 5H-8M-4 0L-9 5-4 10', 2.6)],
  /** 落とし穴 */
  pit: [area('M-12 7a12 5 0 1 0 24 0a12 5 0 1 0-24 0z'), line('M0-12V-2M-4-5.500L0-1.500 4-5.500', 2.6)],

  // ---- あみだくじ ----
  /** 名前を書く */
  pencil: [line('M-10 10L-8.5 4 5-9.500 9.500-5-4 8.500zM2-6.500L6.500-2')],
  /** 線を足す */
  ladder: [line('M-9-11V11M9-11V11'), line('M-9 0H9', 3.4)],
  /** たどるまで見えない線 */
  hiddenLine: [line('M-9-11V11M9-11V11'), line('M-7 0h2M-1 0h2M5 0h2', 2.6)],
  /** 全員まとめて */
  people: [area(circle(-5.5, -4, 3.6)), area(circle(5.5, -4, 3.6)), area('M-12 9a6.500 6.500 0 0 1 12 0zM0 9a6.500 6.500 0 0 1 12 0z')],

  // ---- タイピング ----
  bulb: [line('M-3 5C-3 2-7 0-7-4a7 7 0 0 1 14 0C7 0 3 2 3 5zM-2.5 9h5')],
  keyboard: [line(rect(-12, -7, 24, 15)), area([-7, -2.5, 2, 6.5].map((x) => circle(x, -2.5, 1.3)).join('')), line('M-5 3.5H5')],
  speed: [line('M-9.5 7a10.5 10.5 0 1 1 19 0'), line('M0 3L5-4', 3), area(circle(0, 3, 2.4))],
  target: [line(`${circle(0, 0, 10)}${circle(0, 0, 5)}`), area(circle(0, 0, 1.6))],
} satisfies Record<string, Shape[]>

export type Icon = keyof typeof ICONS

/** ページに置く絵。 */
export function icon(name: Icon): string {
  const paths = (ICONS[name] as readonly Shape[]).map(({ d, fill, width = 0, faint, white }) => {
    const color = white ? '#fff' : 'currentColor'
    return `<path d="${d}" fill="${fill ? color : 'none'}"${width > 0 ? ` stroke="${color}" stroke-width="${width}"` : ''}${faint ? ' opacity=".3"' : ''}/>`
  })
  return `<svg class="icon" data-name="${name}" viewBox="-13 -13 26 26" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths.join('')}</svg>`
}

/** canvas に描く絵。(x, y) が中央。 */
export function drawIcon(context: CanvasRenderingContext2D, name: Icon, x: number, y: number, color: string, scale = 1) {
  context.save()
  context.translate(x, y)
  context.scale(scale, scale)
  context.lineCap = 'round'
  context.lineJoin = 'round'
  const alpha = context.globalAlpha
  for (const { d, fill, width = 0, faint, white } of ICONS[name] as readonly Shape[]) {
    context.globalAlpha = faint ? alpha * 0.3 : alpha
    context.strokeStyle = context.fillStyle = white ? '#fff' : color
    context.lineWidth = width
    const path = pathOf(d)
    if (fill) context.fill(path)
    if (width > 0) context.stroke(path)
  }
  context.restore()
}

const paths = new Map<string, Path2D>()
/** 同じ絵を毎回読み直さないように、1回作ったら取っておく。 */
function pathOf(d: string): Path2D {
  const path = paths.get(d) ?? new Path2D(d)
  paths.set(d, path)
  return path
}

/** 色の付いた丸の中に、白い絵を描く。 */
export function drawBadge(context: CanvasRenderingContext2D, name: Icon, x: number, y: number, color: string, radius: number) {
  context.fillStyle = color
  context.beginPath()
  context.arc(x, y, radius, 0, Math.PI * 2)
  context.fill()
  drawIcon(context, name, x, y, '#fff', radius / 18)
}
