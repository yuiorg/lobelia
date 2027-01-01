import { checkSounds } from '../../src/soundCheck.ts'
import { SOUNDS, notesFor } from './sound.ts'

checkSounds(Object.fromEntries(SOUNDS.map((sound) => [sound, notesFor(sound)])))
