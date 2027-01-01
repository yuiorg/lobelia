import { expect, it } from 'vitest'
import { checkSounds } from '../../src/soundCheck.ts'
import { createBlocks } from './blocks.ts'
import { createEnemy } from './enemy.ts'
import { bonusNotes, notesFor } from './sound.ts'
import { STAGES } from './stages.ts'

it('どの面のブロックにも音があり、上の段ほど高い', () => {
  for (const { rows } of STAGES) {
    // 同じ段のブロックは同じ音なので、段ごとに1つにまとめる
    const byRow = new Map(createBlocks(rows).map((block) => [block.row, block]))
    const pitches = Array.from(byRow.values(), (block) => notesFor({ type: 'break', block, combo: 1 })[0].frequency)
    expect(pitches).toEqual([...new Set(pitches)].sort((a, b) => b - a))
  }
})

it('コンボが増えるほど、音が高くなる', () => {
  const pitches = [2, 3, 4, 6, 7, 8, 9, 11].map((combo) => notesFor({ type: 'combo', combo })[0].frequency)
  expect(pitches).toEqual([...new Set(pitches)].sort((a, b) => a - b))
})

const breaks = createBlocks(STAGES[0].rows).map((block) => [`break ${block.score}`, notesFor({ type: 'break', block, combo: 1 })])
const others = (['launch', 'bounce', 'wall', 'floor', 'shrink', 'lost', 'over', 'cleared', 'completed'] as const).map((type) => [
  type,
  notesFor({ type }),
])
const defeat = ['defeat', notesFor({ type: 'defeat', enemy: createEnemy() })]
const blast = ['blast', notesFor({ type: 'blast', x: 0, y: 0 })]
const caught = ['catch', notesFor({ type: 'catch', kind: 'wide' })]
const combos = [2, 5, 11].map((combo) => [`combo ${combo}`, notesFor({ type: 'combo', combo })])
const bonuses = [1, 5].map((count) => [`bonus ${count}`, bonusNotes(count)])
checkSounds(Object.fromEntries([...breaks, ...others, defeat, blast, caught, ...combos, ...bonuses]))
