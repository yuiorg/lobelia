import { expect, it } from 'vitest'
import { createBlocks } from './blocks.ts'
import { notesFor } from './sound.ts'
import { STAGES } from './stages.ts'

it('どの面のブロックにも音があり、上の段ほど高い', () => {
  for (const { rows } of STAGES) {
    const pitches = rows.map((_, row) => {
      const block = createBlocks(rows).find((block) => block.row === row)!
      return notesFor({ type: 'break', block })[0].frequency
    })
    expect(pitches).toEqual([...new Set(pitches)].sort((a, b) => b - a))
  }
})
