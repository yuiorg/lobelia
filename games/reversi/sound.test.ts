import { checkSounds } from '../../src/soundCheck.ts'
import { notesFor } from './sound.ts'

checkSounds({
  '石を1つ裏返す': notesFor({ type: 'place', turns: [1] }),
  '石をたくさん裏返す': notesFor({ type: 'place', turns: [1, 1, 2, 2, 3, 4, 5, 6] }),
  'パス': notesFor({ type: 'pass' }),
  '勝ち': notesFor({ type: 'won' }),
  '負け': notesFor({ type: 'lost' }),
  '引き分け': notesFor({ type: 'draw' }),
})
