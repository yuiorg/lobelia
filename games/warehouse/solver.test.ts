import { expect, it } from 'vitest'
import { isCleared, parseLevel, step } from './rules.ts'
import { aliveCells, solve } from './solver.ts'

it('いちばん短い解き方を返し、そのとおりに動くとクリアになる', () => {
  const level = parseLevel(['######', '#    #', '#@$ .#', '#    #', '######'])
  const path = solve(level)!
  expect(path).toEqual(['right', 'right'])
  expect(isCleared(level, path.reduce((state, direction) => step(level, state, direction)!, level.start))).toBe(true)
})

it('回り込む手数も数える', () => {
  expect(solve(parseLevel(['######', '#    #', '#.$@ #', '######']))).toHaveLength(1)
  expect(solve(parseLevel(['######', '#    #', '#@$. #', '######']))).toHaveLength(1)
  expect(solve(parseLevel(['######', '#    #', '#.$  #', '#@   #', '######']))).toHaveLength(4)
})

it('荷物が角にあったり、荷物どうしで動けなかったりする面は、解けない', () => {
  expect(solve(parseLevel(['#####', '#$ .#', '# @ #', '#####']))).toBeNull()
  expect(solve(parseLevel(['######', '#@$$.#', '#   .#', '######']))).toBeNull()
})

it('角や、置き場のない壁ぎわは、荷物を置いてはいけない場所とわかる', () => {
  const level = parseLevel(['######', '#@   #', '# $. #', '#    #', '######'])
  // 壁ぎわを1周する10マスのうち、どこからも置き場へは運べない
  expect([...aliveCells(level)].toSorted((a, b) => a - b)).toEqual([14, 15])
})
