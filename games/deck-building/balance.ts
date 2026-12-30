import { availableParallelism } from 'node:os'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { finishGame } from './autopilot.ts'
import type { Style } from './autopilot.ts'
import { CARDS, REWARDS } from './cards.ts'
import type { CardId } from './cards.ts'
import { FIGHTS, LEVELS } from './enemies.ts'
import type { Level } from './enemies.ts'
import type { Game } from './game.ts'

/**
 * 自動でたくさん遊び、難しさとカードの強さを表にする。
 * 使い方: node games/deck-building/balance.ts [遊ぶ回数]
 */
type Job = { level: Level; style: Style; extra: CardId | null; runs: number }
/** 何戦目で負けたかの回数。最後はクリアした回数。 */
type Result = number[]

const percent = (rate: number) => `${Math.round(rate * 100)}%`.padStart(4)

/** そのカードを2枚多く持って始める。 */
function withCards(game: Game, id: CardId): Game {
  const cards = [0, 1].map(() => ({ id, up: false }))
  return { ...game, deck: [...game.deck, ...cards], battle: { ...game.battle, draw: [...cards, ...game.battle.draw] } }
}

function run({ level, style, extra, runs }: Job): Result {
  const result = Array<number>(FIGHTS + 1).fill(0)
  for (let i = 0; i < runs; i++) {
    const game = finishGame(level, i * 7717 + 1, style, extra ? (game) => withCards(game, extra) : undefined)
    result[game.phase === 'won' ? FIGHTS : game.fight]++
  }
  return result
}

/** CPUの数だけ同時に進める。 */
async function runAll(jobs: Job[]): Promise<Result[]> {
  const results: Result[] = []
  let next = 0
  const workers = Array.from({ length: Math.min(jobs.length, availableParallelism()) }, async () => {
    const worker = new Worker(new URL(import.meta.url), { workerData: 'balance' })
    while (next < jobs.length) {
      const index = next++
      results[index] = await new Promise((resolve, reject) => {
        worker.once('message', resolve)
        worker.once('error', reject)
        worker.postMessage(jobs[index])
      })
    }
    await worker.terminate()
  })
  await Promise.all(workers)
  return results
}

if (isMainThread) {
  const runs = Number(process.argv[2] ?? 300)
  const levels = LEVELS.flatMap((level) => (['careful', 'careless'] as const).map((style) => ({ level, style, extra: null, runs })))
  const cards = REWARDS.map((extra) => ({ level: 'normal' as const, style: 'careful' as const, extra, runs }))
  const results = await runAll([...levels, ...cards])
  levels.forEach(({ level, style }, i) => {
    console.log(level, style, 'クリア', percent(results[i][FIGHTS] / runs), '負けた戦い', results[i].slice(0, FIGHTS).join(' '))
  })
  const base = results[LEVELS.indexOf('normal') * 2][FIGHTS]
  console.log('2枚多く持って始めたときの、クリアする割合の変化')
  cards
    .map(({ extra }, i) => ({ name: CARDS[extra].name, change: (results[levels.length + i][FIGHTS] - base) / runs }))
    .sort((a, b) => b.change - a.change)
    .forEach(({ name, change }) => console.log(percent(change), name))
} else if (workerData === 'balance') {
  parentPort!.on('message', (job: Job) => parentPort!.postMessage(run(job)))
}
