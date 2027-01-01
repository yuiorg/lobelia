import { isRed, rankOf, shuffle, suitOf } from './cards.ts'
import type { Card } from './cards.ts'
import { isEasy } from './casual.ts'
import { FOUNDATION, JOKER_HOME, STOCK, TABLEAU, WASTE, apply, canPlace, deal, isCleared } from './rules.ts'
import type { DrawCount, Move, Table } from './rules.ts'

/** 山札を draws 回めくってから、move で動かす。score が高いほど先に試す。 */
type Step = { draws: number; move: Exclude<Move, 'draw'>; score: number }

type Node = { table: Table; steps: Step[]; path: Path | null }
type Path = { step: Step; parent: Path | null }

/**
 * 裏向きのカードも見えるものとして、ジョーカーを使わずに、クリアまでの操作を1つ探す。
 * limit 通りの場を調べても見つからなければ、解けるかどうかわからないまま null を返す。
 */
export function solve(start: Table, drawCount: DrawCount, limit: number): Move[] | null {
  const seen = new Set([keyOf(start, drawCount)])
  const stack: Node[] = [{ table: start, steps: stepsFrom(start, drawCount), path: null }]
  while (stack.length > 0 && seen.size < limit) {
    const node = stack.at(-1)!
    const step = node.steps.pop()
    if (!step) {
      stack.pop()
      continue
    }
    const table = run(node.table, step, drawCount)
    const path = { step, parent: node.path }
    if (isCleared(table)) return movesOf(path)
    const key = keyOf(table, drawCount)
    if (seen.has(key)) continue
    seen.add(key)
    stack.push({ table, steps: stepsFrom(table, drawCount), path })
  }
  return null
}

function run(table: Table, { draws, move }: Step, drawCount: DrawCount): Table {
  let next = table
  for (let i = 0; i < draws; i++) next = apply(next, 'draw', drawCount)!
  return apply(next, move, drawCount)!
}

function movesOf(path: Path): Move[] {
  const steps: Step[] = []
  for (let at: Path | null = path; at; at = at.parent) steps.push(at.step)
  return steps.toReversed().flatMap(({ draws, move }) => [...Array.from({ length: draws }, () => 'draw' as const), move])
}

/** 同じ場かどうかを見分ける文字列。場札の列の並び順だけが違う場は、同じとみなす。 */
function keyOf({ piles, hidden }: Table, drawCount: DrawCount): string {
  const columns = piles.slice(TABLEAU, JOKER_HOME).map((pile, i) => `${hidden[i]}:${pile.join()}`)
  // 1枚ずつめくるなら、どこまでめくっていても、残っているカードは全部使える
  const position = drawCount === 1 ? '' : piles[WASTE].length
  return `${columns.sort().join('/')}|${piles[STOCK].length + piles[WASTE].length}:${position}`
}

/** 試す価値のある操作を、後ろほど先に試す順に並べて返す。 */
function stepsFrom(table: Table, drawCount: DrawCount): Step[] {
  const { piles, hidden } = table
  const steps: Step[] = []
  const add = (step: Step) => steps.push(step)

  for (let from = TABLEAU; from < JOKER_HOME; from++) {
    const pile = piles[from]
    if (pile.length === 0) continue
    const down = hidden[from - TABLEAU]
    const top = pile.at(-1)!
    const home = FOUNDATION + suitOf(top)
    if (canPlace(table, home, top, 1)) {
      const step = { draws: 0, move: { from, count: 1, to: home }, score: pile.length - 1 === down ? 90 + down : 70 }
      // もう重ねる先として使わないカードなら、ほかの操作は試さなくてよい
      if (isSafe(table, top)) return [step]
      add(step)
    }
    for (let index = down; index < pile.length; index++) {
      const opens = index === down
      // 列の途中から動かすのは、下から出てくるカードを組札に重ねられるときだけにする
      if (!opens && !canPlace(table, FOUNDATION + suitOf(pile[index - 1]), pile[index - 1], 1)) continue
      // 空いた列へKから動かしても、何も変わらない
      if (index === 0 && rankOf(pile[0]) === 13) continue
      const to = columnFor(table, pile[index], from)
      if (to) add({ draws: 0, move: { from, count: pile.length - index, to }, score: opens ? 80 + down : 40 })
    }
  }

  for (const { card, draws } of reachable(table, drawCount)) {
    const home = FOUNDATION + suitOf(card)
    if (canPlace(table, home, card, 1)) add({ draws, move: { from: WASTE, count: 1, to: home }, score: 60 - draws / 100 })
    const to = columnFor(table, card, WASTE)
    if (to) add({ draws, move: { from: WASTE, count: 1, to }, score: 50 - draws / 100 })
  }
  return steps.sort((a, b) => a.score - b.score)
}

/** card を置ける場札の列。空いた列はどれも同じなので、1つだけ選ぶ。 */
function columnFor(table: Table, card: Card, from: number): number | null {
  for (let to = TABLEAU; to < JOKER_HOME; to++) if (to !== from && canPlace(table, to, card, 1)) return to
  return null
}

/** 反対の色の、1つ小さいカードが場に残っていないか。残っていなければ、組札に重ねても困らない。 */
function isSafe({ piles }: Table, card: Card): boolean {
  const others = isRed(card) ? [0, 2] : [1, 3]
  return others.every((suit) => piles[FOUNDATION + suit].length >= rankOf(card) - 1)
}

/** 山札をめくっていくと使える札と、それまでにめくる回数。 */
function reachable({ piles }: Table, drawCount: DrawCount): { card: Card; draws: number }[] {
  // めくる順に1列に並べ、何枚目までめくったかで表す
  const cards = [...piles[WASTE], ...piles[STOCK].toReversed()]
  const found = []
  const seen = new Set<number>()
  let position = piles[WASTE].length
  for (let draws = 0; !seen.has(position); draws++) {
    seen.add(position)
    if (position > 0) found.push({ card: cards[position - 1], draws })
    position = position === cards.length ? 0 : Math.min(position + drawCount, cards.length)
  }
  return found
}

/** 1つの配り方で調べる場の数の上限。ふつうは何度か配り直しても、一瞬で見つかる。 */
const LIMIT = 2000

/**
 * 最後まで解けるとわかった配り方だけを返す。
 * 3枚ずつめくると使える札が減ってずっと難しくなるので、先を読まなくてもクリアしやすい配り方に絞る。
 */
export function shuffleSolvable(random: () => number, drawCount: DrawCount): Card[] {
  while (true) {
    const cards = shuffle(random)
    const table = deal(cards)
    if (drawCount === 3 && !isEasy(table, drawCount, random)) continue
    if (solve(table, drawCount, LIMIT)) return cards
  }
}
