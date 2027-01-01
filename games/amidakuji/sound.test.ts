import { checkSounds } from '../../src/soundCheck.ts'
import { notesFor } from './sound.ts'
import type { Sound } from './sound.ts'

const sounds: Sound[] = ['cross', 'hit', 'miss']
checkSounds(Object.fromEntries(sounds.map((name) => [name, notesFor(name)])))
