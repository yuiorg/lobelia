import { expect, it } from 'vitest'
import { checkSounds } from '../../src/soundCheck.ts'
import type { GameEvent } from './game.ts'
import { SOUNDS, soundsFor } from './sound.ts'

const kill = (kind: 'scout' | 'heavy'): GameEvent => ({ type: 'kill', kind, x: 0, y: 0 })

it('同時に何機倒しても、倒した音は1つだけ鳴る', () => {
  expect(soundsFor([kill('scout'), kill('scout')])).toEqual(['small'])
  expect(soundsFor([kill('scout'), kill('heavy')])).toEqual(['large'])
})

checkSounds(SOUNDS)
