import { checkSounds } from '../../src/soundCheck.ts'
import { notesFor } from './sound.ts'
import type { Sound } from './sound.ts'

const sounds: Sound[] = ['add', 'remove', 'cross', 'arrive', 'hit']
checkSounds(Object.fromEntries(sounds.map((name) => [name, notesFor(name)])))
