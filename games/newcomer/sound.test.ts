import { checkSounds } from '../../src/soundCheck.ts'
import { FOUND_FREQUENCIES, notesFor } from './sound.ts'

// 当てたときの音は1回に1つだけ鳴るので、いちばん低い音と高い音で確かめる
checkSounds({
  curtain: notesFor('curtain'),
  'found 1': notesFor('found', 1),
  'found 10': notesFor('found', FOUND_FREQUENCIES.length),
  joker: notesFor('joker'),
  wrong: notesFor('wrong'),
  cleared: notesFor('cleared'),
})
