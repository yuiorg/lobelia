import { FOUNDATION, JOKER_HOME, PILES, STOCK, TABLEAU, WASTE, isTableau } from './rules.ts'
import type { DrawCount, Table } from './rules.ts'

/** 画面上の場所（px） */
export type Place = { x: number; y: number; pile: number; index: number; faceUp: boolean }
export type Layout = {
  width: number
  height: number
  /** カードの番号ごとの場所 */
  cards: Place[]
  /** 置き場ごとの、いちばん下のカードの場所 */
  piles: { x: number; y: number }[]
}

const RATIO = 1.4
/** カードの幅に対する、列どうしのすき間 */
const GAP = 0.1
/** 重なった場札をずらす量。カードの高さに対する割合 */
const UP = 0.33
const DOWN = 0.15
/** 列が長くて入りきらないときに、裏向きのカードをここまで詰める */
const DOWN_MIN = 0.05
/** 組札の下に、少なくとも高さ何枚ぶんの場所を取るか */
const COLUMN_HEIGHTS = 2.7

/** 盤面の広さに合わせて、カードの大きさと場所を決める。ジョーカーの置き場は盤面の外にあるので、jokerHome で受け取る。 */
export function arrange(
  { piles, hidden }: Table,
  boardWidth: number,
  boardHeight: number,
  drawCount: DrawCount,
  jokerHome = { x: 0, y: 0 },
): Layout {
  const width = Math.min(boardWidth / (7 + 6 * GAP), boardHeight / ((1 + COLUMN_HEIGHTS) * RATIO + GAP * 2))
  const height = width * RATIO
  const step = width * (1 + GAP)
  const left = (boardWidth - step * 7 + width * GAP) / 2
  const top = height + width * GAP * 2

  // 上の段は、山札、めくった札、1つ空けて組札の順に並べる
  const bases = Array.from({ length: PILES }, (_, pile) => {
    if (pile === JOKER_HOME) return jokerHome
    if (isTableau(pile)) return { x: left + step * (pile - TABLEAU), y: top }
    return { x: left + step * (pile < FOUNDATION ? pile : pile + 1), y: 0 }
  })

  const cards: Place[] = []
  piles.forEach((pile, number) => {
    const { x, y } = bases[number]
    const down = isTableau(number) ? hidden[number - TABLEAU] : 0
    const [downStep, upStep] = columnSteps(down, pile.length, height, boardHeight - top)
    const fanned = Math.min(pile.length, drawCount)
    pile.forEach((card, index) => {
      let dx = 0
      let dy = 0
      if (isTableau(number)) dy = Math.min(index, down) * downStep + Math.max(index - down, 0) * upStep
      // 3枚ずつめくるときは、上の3枚が見えるように横へずらす
      if (number === WASTE) dx = Math.max(index - pile.length + fanned, 0) * width * 0.45
      const faceUp = number !== STOCK && index >= down
      cards[card] = { x: x + dx, y: y + dy, pile: number, index, faceUp }
    })
  })
  return { width, height, cards, piles: bases }
}

/** 裏向きと表向きの、1枚ごとにずらす量。列が space に入りきるように、裏向き、表向きの順に詰める。 */
function columnSteps(down: number, length: number, height: number, space: number): [down: number, up: number] {
  const up = Math.max(length - down - 1, 0)
  const room = space - height
  if (down * DOWN * height + up * UP * height <= room) return [DOWN * height, UP * height]
  const downStep = down === 0 ? 0 : Math.min(Math.max((room - up * UP * height) / down, DOWN_MIN * height), DOWN * height)
  return [downStep, up === 0 ? 0 : Math.min((room - down * downStep) / up, UP * height)]
}

type Rect = { x: number; y: number; bottom?: number }

/**
 * 持っているカードを離したときに置く場所を、重なりの広い順に選ぶ。なければ null。
 * targets は、ルールの上で置ける置き場だけを渡す。
 */
export function dropPile(layout: Layout, held: { x: number; y: number }, targets: readonly number[]): number | null {
  let best: number | null = null
  let bestArea = 0
  for (const pile of targets) {
    // 盤面の外なので、ドラッグでは片付けない
    if (pile === JOKER_HOME) continue
    // 組札は、どのマークの場所に置いても、正しい場所へ入れる
    const spots: Rect[] = isTableau(pile) ? [column(layout, pile)] : layout.piles.slice(FOUNDATION, TABLEAU)
    for (const spot of spots) {
      const area = overlap(layout, held, spot)
      if (area > bestArea) [best, bestArea] = [pile, area]
    }
  }
  return best
}

/** 場札の列の、いちばん上から、いちばん手前のカードの下までの範囲。 */
function column(layout: Layout, pile: number): Rect {
  const bottoms = layout.cards.filter((place) => place.pile === pile).map(({ y }) => y + layout.height)
  return { ...layout.piles[pile], bottom: Math.max(layout.piles[pile].y + layout.height, ...bottoms) }
}

function overlap({ width, height }: Layout, held: { x: number; y: number }, { x, y, bottom = y + height }: Rect): number {
  const w = width - Math.abs(held.x - x)
  const h = Math.min(held.y + height, bottom) - Math.max(held.y, y)
  return Math.max(w, 0) * Math.max(h, 0)
}

