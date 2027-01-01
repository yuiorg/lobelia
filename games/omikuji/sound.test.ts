import { checkSounds } from '../../src/soundCheck.ts'
import { notesFor } from './sound.ts'

checkSounds({ shake: notesFor('shake'), open: notesFor('open'), best: notesFor('best') })
