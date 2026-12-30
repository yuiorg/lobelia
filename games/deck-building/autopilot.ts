import { canPlay, copyBattle, passTurn, shuffle, useCard } from './battle.ts'
import type { Battle, Random } from './battle.ts'
import { specOf } from './cards.ts'
import type { Card, CardId } from './cards.ts'
import type { Level } from './enemies.ts'
import { MAX_HP, choose, discard, endTurn, isBoss, play, rest, startGame, toSeed, upgrade } from './game.ts'
import type { Game } from './game.ts'

/** 公開するページでは使わない。難しさを確かめるために、テストと balance.ts で代わりに遊ぶ。 */

/** テストのたびに同じ結果になる乱数。 */
export function createRandom(seed: number): Random {
  let state = seed
  return () => (state = (state * 48271) % 2147483647) / 2147483647
}

/** 番を終えたところの良さ。大きいほどよい。 */
function evaluate(battle: Battle): number {
  if (battle.enemy.hp === 0) return 10000 + battle.player.hp * 10
  const after = copyBattle(battle)
  // 次に引くカードを知らないまま考える
  passTurn(after, () => 0.5)
  const { player, enemy } = after
  if (enemy.hp === 0) return 9000 + player.hp * 10
  if (player.hp === 0) return -10000 - enemy.hp
  const poison = Math.min(enemy.hp, (enemy.poison * (enemy.poison + 1)) / 2)
  return (
    player.hp * 1.6 -
    (enemy.hp - poison * 0.8) +
    (player.power - enemy.power) * 3.5 +
    enemy.weak * 3 +
    enemy.expose * 4 -
    player.poison * 2 +
    player.thorns * 4 +
    after.blockEachTurn * 4 +
    after.poisonEachTurn * 9 +
    after.drawEachTurn * 9
  )
}

/** 手札の使い方をすべて試し、いちばん良い1枚目を返す。使わずに番を終えるほうが良ければ null。 */
function bestCard(start: Battle, random: Random): number | null {
  let budget = 400
  const seen = new Set<string>()
  function search(battle: Battle): { score: number; first: number | null } {
    let best: { score: number; first: number | null } = { score: evaluate(battle), first: null }
    if (battle.enemy.hp === 0) return best
    const tried = new Set<string>()
    battle.hand.forEach((card, index) => {
      const name = card.id + card.up
      if (tried.has(name) || !canPlay(battle, card) || budget <= 0) return
      tried.add(name)
      const next = copyBattle(battle)
      useCard(next, index, () => 0.5)
      const { player, enemy } = next
      const key = [next.energy, player.block, player.hp, player.power, enemy.hp, enemy.poison, enemy.expose, enemy.weak]
      const state = `${key} ${next.hand.map((c) => c.id + c.up).sort()}`
      if (seen.has(state)) return
      seen.add(state)
      budget--
      const { score } = search(next)
      if (score > best.score) best = { score, first: index }
    })
    return best
  }
  const battle = copyBattle(start)
  // 山札の順番は見えないので、混ぜてから考える
  battle.draw = shuffle(battle.draw, random)
  return search(battle).first
}

/** カードの好み。人がだいたいこう選ぶだろうという目安。 */
const TASTE: Partial<Record<CardId, number>> = { slash: 1, guard: 1, opening: 4 }
const has = (deck: readonly Card[], ...ids: CardId[]) => deck.filter((card) => ids.includes(card.id)).length

function wish(deck: readonly Card[], { id }: Card): number {
  const copies = has(deck, id)
  const poison = has(deck, 'poison', 'venomBlade', 'swamp')
  if (id === 'brew') return poison >= 2 ? 6 : 1
  if (id === 'ram') return has(deck, 'wall', 'stance', 'bash', 'dodge') >= 2 ? 6 : 2
  return (TASTE[id] ?? 5) - copies * 0.8 + (id === 'poison' || id === 'swamp' ? poison * 0.5 : 0)
}

export type Style = 'careful' | 'careless'

/** 冒険を最後まで進める。careless は、使えるカードをでたらめに使う。 */
export function finishGame(level: Level, seed: number, style: Style = 'careful', begin?: (game: Game) => Game): Game {
  const random = createRandom(toSeed(((seed * 7919) % 10007) / 10007))
  const created = startGame(level, seed)
  let game = begin ? begin(created) : created
  for (let count = 0; count < 5000; count++) {
    if (game.phase === 'won' || game.phase === 'lost') return game
    game = advance(game, style, random)
  }
  throw new Error('冒険が終わりません')
}

function advance(game: Game, style: Style, random: Random): Game {
  const { battle, deck } = game
  if (game.phase === 'battle') {
    let index: number | null
    if (style === 'careful') index = bestCard(battle, random)
    else {
      const usable = battle.hand.flatMap((card, i) => (canPlay(battle, card) ? [i] : []))
      index = usable.length > 0 ? usable[Math.floor(random() * usable.length)] : null
    }
    return (index === null ? endTurn(game) : play(game, index))!.game
  }
  if (game.phase === 'reward') {
    const wishes = game.offers.map((card) => wish(deck, card) + random() * 3)
    return choose(game, wishes.indexOf(Math.max(...wishes)))!
  }
  if (game.hp < MAX_HP * (isBoss(game.fight + 1) ? 0.7 : 0.5)) return rest(game)!
  const ranked = deck.map((card, index) => ({ index, card, value: wish(deck, card) + specOf(card).cost }))
  const basics = deck.findIndex((card) => card.id === 'slash')
  if (basics >= 0 && random() < 0.4) return discard(game, basics)!
  const target = ranked.filter(({ card }) => !card.up).sort((a, b) => b.value - a.value)[0]
  return target ? upgrade(game, target.index)! : rest(game)!
}

