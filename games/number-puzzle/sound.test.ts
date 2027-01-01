import { expect, it } from 'vitest'
import { checkSounds } from '../../src/soundCheck.ts'
import { notesFor } from './sound.ts'

const merge = (value: number) => notesFor({ type: 'merge', value })

it('4096までは、大きい数字ができるほど高い音になり、その先は同じ高さになる', () => {
  const pitches = Array.from({ length: 11 }, (_, i) => merge(2 ** (i + 2))[0].frequency)
  expect(pitches).toEqual([...new Set(pitches)].sort((a, b) => a - b))
  expect(merge(8192)).toEqual(merge(4096))
  expect(merge(2 ** 26)).toEqual(merge(4096))
})

// 1回の操作で鳴る合わさる音は1つだけなので、いちばん低い音と高い音で確かめる
checkSounds({
  move: notesFor({ type: 'move' }),
  'merge 4': merge(4),
  'merge 4096': merge(4096),
  reached: notesFor({ type: 'reached' }),
  over: notesFor({ type: 'over' }),
  ranked: notesFor({ type: 'ranked' }),
  record: notesFor({ type: 'record' }),
})
