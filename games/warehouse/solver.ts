import type { Direction } from '../../src/swipe.ts'
import { DIRECTIONS, floorOf, isCleared, offset, step } from './rules.ts'
import type { Level, State } from './rules.ts'

/**
 * いちばん少ない手数の解き方を探す。解けなければ null。
 * 同じ手数で行ける形を1手ずつ広げながら全部調べるので、見つかった解き方より短いものはない。
 */
export function solve(level: Level): Direction[] | null {
  const alive = aliveCells(level)
  const size = level.walls.length
  // どの荷物がどこにあっても同じなので、並べ替えてから1つの数にする
  const keyOf = ({ player, boxes }: State) => boxes.toSorted((a, b) => a - b).reduce((key, box) => key * size + box, player)

  type Node = { state: State; from: Node | null; direction: Direction | null }
  const seen = new Set([keyOf(level.start)])
  let nodes: Node[] = [{ state: level.start, from: null, direction: null }]
  while (nodes.length > 0) {
    const nexts: Node[] = []
    for (const node of nodes) {
      if (isCleared(level, node.state)) {
        const path: Direction[] = []
        for (let at = node; at.from; at = at.from) path.unshift(at.direction!)
        return path
      }
      for (const direction of DIRECTIONS) {
        const state = step(level, node.state, direction)
        if (!state) continue
        // 押した荷物が、置き場へ運べない場所に入ったら、その先は調べない
        if (state.boxes !== node.state.boxes && !state.boxes.every((box) => alive.has(box))) continue
        const key = keyOf(state)
        if (seen.has(key)) continue
        seen.add(key)
        nexts.push({ state, from: node, direction })
      }
    }
    nodes = nexts
  }
  return null
}

/** 荷物が1つだけなら、どれかの置き場まで運べるマス。置き場から逆に引いて調べる。 */
export function aliveCells(level: Level): Set<number> {
  const floor = new Set(floorOf(level))
  const alive = new Set(level.goals)
  for (const cell of alive) {
    for (const direction of DIRECTIONS) {
      const d = offset(level, direction)
      if (floor.has(cell + d) && floor.has(cell + 2 * d)) alive.add(cell + d)
    }
  }
  return alive
}
