import { expect, it } from 'vitest'
import { checkSounds } from '../../src/soundCheck.ts'
import { notesFor } from './sound.ts'

const home = (rank: number) => notesFor({ type: 'home', rank })

it('組札に重ねる音は、AからKまで順に高くなる', () => {
  const pitches = Array.from({ length: 13 }, (_, i) => home(i + 1)[0].frequency)
  expect(pitches).toEqual([...new Set(pitches)].sort((a, b) => a - b))
})

// 1回の操作で鳴る音は1つだけなので、組札の音は、いちばん低い音と高い音で確かめる
checkSounds({
  draw: notesFor({ type: 'draw' }),
  place: notesFor({ type: 'place' }),
  joker: notesFor({ type: 'joker' }),
  'home A': home(1),
  'home K': home(13),
  cleared: notesFor({ type: 'cleared' }),
})
