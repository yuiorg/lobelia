import { beamsAt, isInBeam, isJustLit, isOver } from './beam.ts'
import type { Beam } from './beam.ts'
import { BOMB_DAMAGE, BOMB_RADIUS, BOMB_SECONDS, MAX_BOMB_LEVEL, flyBomb, isBurnt, reachOf } from './bomb.ts'
import type { Bomb } from './bomb.ts'
import { BOSS_ENTER_SECONDS, ENEMIES, canFire, createEnemy, moveEnemy, timersFor } from './enemies.ts'
import type { Enemy, Kind } from './enemies.ts'
import { FIELD, STEP, isNear, isOutside, move } from './field.ts'
import type { Moving, Point } from './field.ts'
import { MAX_HELPERS, addHelper, helperShot, isCrashed, moveHelper } from './helper.ts'
import type { Helper } from './helper.ts'
import { BULLET_RADIUS, bulletsOf } from './pattern.ts'
import { MAX_POWER, PLAYER, SHOT, SHOT_SECONDS, START, clampToField, shotsFrom } from './player.ts'
import { STAGES } from './stages.ts'

/** 始めたときの残りの数。 */
export const LIVES = 4
/** 撃たれたあと、当たらない秒数。 */
const REVIVE_SECONDS = 2.5
/** バリアが壊れたあと、当たらない秒数と、弾が消える半径。 */
const GUARDED_SECONDS = 1.5
const GUARDED_REACH = 110
/** 面を終えてから、次の面が始まるまでの秒数。 */
export const CLEARED_SECONDS = 4
/** 倒されたボスが、爆発しながら崩れていく秒数。 */
export const DYING_SECONDS = 2.6
/** 崩れている間に、小さな爆発が起きる間隔（秒）。 */
const BLAST_SECONDS = 0.2
/** 敵をこの数だけ倒すたびに、アイテムが落ちる。 */
const KILLS_PER_ITEM = 10
/** 自機とアイテムの中心がこれより近いと取れる。 */
const CATCH_DISTANCE = 36
/** もう効き目のないアイテムを取ったときに入る得点。 */
const SPARE_ITEM_SCORE = 500
/** 全面クリアしたとき、残り1機につき足す得点。 */
export const BONUS_PER_LIFE = 3000
/** 全面クリアしたとき、残った子機1機につき足す得点。 */
export const BONUS_PER_HELPER = 1000

/** power: 弾が強くなる、bomb: ボムの爆発が大きくなる、shield: 1回だけ守るバリアが付く、helper: 一緒に撃つ子機が付く、life: 残りが1つ増える */
export type ItemKind = 'power' | 'bomb' | 'shield' | 'helper' | 'life'
export type Item = Point & { kind: ItemKind }

/** 敵が落とすアイテムの順番。強くなるものを先に出し、守りと攻めを交互にする。 */
const DROPS: readonly Exclude<ItemKind, 'life'>[] = ['power', 'shield', 'power', 'helper', 'bomb']

/** playing: 戦っている、dying: 倒したボスが崩れている、cleared: ボスが消え、次の面を待っている、completed: 全部の面を終えた、over: 残りがなくなった */
export type Phase = 'playing' | 'dying' | 'cleared' | 'completed' | 'over'

/** 音や演出を付けるきっかけ。 */
export type GameEvent =
  | { type: 'kill'; kind: Kind; x: number; y: number }
  /** reach: 爆発の半径、bullets: 爆発で消えた弾の場所 */
  | { type: 'bombed'; x: number; y: number; reach: number; bullets: readonly Point[] }
  | { type: ItemKind | 'hurt' | 'guarded' | 'lost' | 'warning' | 'change' | 'beaten' | 'blast' | 'beam' | 'cleared' | 'completed' | 'over'; x: number; y: number }

/** 弾が多いので、作り直さずに中身を書き換える。 */
export type Game = {
  phase: Phase
  /** 何面目か。0 から数える。 */
  stage: number
  /** 今の phase か面に入ってからの秒数。 */
  time: number
  player: Point
  /** 今の自機も含めた残りの数。 */
  lives: number
  /** ボムの強さ。1 から MAX_BOMB_LEVEL まで。 */
  bombLevel: number
  /** 次のボムを撃ち出すまでの秒数。 */
  fuse: number
  /** 飛んでいるボム。 */
  bombs: Bomb[]
  /** 弾の強さ。1 から MAX_POWER まで。 */
  power: number
  /** バリアが付いているか。 */
  shield: boolean
  helpers: Helper[]
  /** 落としたアイテムの数。次に落とすものを決める。 */
  drops: number
  /** 当たらない残りの秒数。 */
  safe: number
  /** 次の弾を撃つまでの秒数。 */
  reload: number
  shots: Moving[]
  bullets: Moving[]
  beams: Beam[]
  enemies: Enemy[]
  items: Item[]
  boss: Enemy | null
  score: number
  kills: number
}

export function createGame(stage = 0): Game {
  return {
    phase: 'playing',
    stage,
    time: 0,
    player: { ...START },
    lives: LIVES,
    bombLevel: 1,
    fuse: BOMB_SECONDS,
    bombs: [],
    power: 1,
    shield: false,
    helpers: [],
    drops: 0,
    safe: 0,
    reload: 0,
    shots: [],
    bullets: [],
    beams: [],
    enemies: [],
    items: [],
    boss: null,
    score: 0,
    kills: 0,
  }
}

export function placePlayer(game: Game, to: Point) {
  if (game.phase !== 'over' && game.phase !== 'completed') game.player = clampToField(to)
}

export function movePlayer(game: Game, by: Point) {
  placePlayer(game, { x: game.player.x + by.x, y: game.player.y + by.y })
}

/** 弾と光線を、すべて消す。 */
function clearShots(game: Game) {
  game.bullets = []
  game.beams = []
}

/** STEP 秒だけ進め、その間に起きたことを返す。 */
export function step(game: Game): GameEvent[] {
  const events: GameEvent[] = []
  if (game.phase === 'over' || game.phase === 'completed') return events
  game.time += STEP
  game.safe = Math.max(game.safe - STEP, 0)

  for (const helper of game.helpers) moveHelper(helper, game.player)
  shoot(game)
  dropItems(game, events)
  if (game.phase === 'dying') {
    collapse(game, events)
    return events
  }
  if (game.phase === 'cleared') {
    if (game.time >= CLEARED_SECONDS) {
      game.phase = 'playing'
      game.stage++
      game.time = 0
    }
    return events
  }

  spawn(game, events)
  for (const enemy of game.enemies) {
    moveEnemy(enemy, game.player)
    fire(game, enemy)
  }
  for (const bullet of game.bullets) move(bullet)
  shineBeams(game, events)
  game.bullets = game.bullets.filter((bullet) => !isOutside(bullet, BULLET_RADIUS))
  hitEnemies(game, events)
  throwBombs(game, events)
  // 上から現れる前の敵は残し、下や横へ去った敵を除く
  game.enemies = game.enemies.filter((enemy) => enemy.age < 1 || !isOutside(enemy, ENEMIES[enemy.kind].radius))
  if (game.phase === 'playing') {
    hitHelpers(game, events)
    hitPlayer(game, events)
  }
  return events
}

function shoot(game: Game) {
  for (const shot of game.shots) move(shot)
  game.shots = game.shots.filter((shot) => !isOutside(shot, SHOT.radius))
  if (game.phase !== 'playing') return
  game.reload -= STEP
  if (game.reload > 0) return
  game.reload += SHOT_SECONDS
  game.shots.push(...shotsFrom(game.player, game.power), ...game.helpers.map(helperShot))
}

/** 取ると、今より強くなるか。 */
function isUseful({ power, bombLevel, shield, helpers }: Game, kind: ItemKind): boolean {
  return {
    power: power < MAX_POWER,
    bomb: bombLevel < MAX_BOMB_LEVEL,
    shield: !shield,
    helper: helpers.length < MAX_HELPERS,
    life: true,
  }[kind]
}

function take(game: Game, kind: ItemKind) {
  if (kind === 'power') game.power++
  else if (kind === 'bomb') game.bombLevel++
  else if (kind === 'shield') game.shield = true
  else if (kind === 'helper') addHelper(game.helpers, game.player)
  else game.lives++
}

/**
 * 次に落とすアイテム。もう効き目のないものは飛ばす。全部そろっていれば、得点になるものを落とす。
 * ただしバリアは、守りすぎにならないように、順番が来たときにだけ落とす。
 */
function nextDrop(game: Game): ItemKind {
  const order = DROPS.map((_, i) => DROPS[(game.drops + i) % DROPS.length])
  const kind = order.find((kind, i) => isUseful(game, kind) && (kind !== 'shield' || i === 0)) ?? order[0]
  game.drops += order.indexOf(kind) + 1
  return kind
}

function dropItems(game: Game, events: GameEvent[]) {
  game.items = game.items.filter((item) => {
    item.y += 95 * STEP
    if (!isNear(item, game.player, CATCH_DISTANCE)) return item.y < FIELD.height + 20
    if (isUseful(game, item.kind)) take(game, item.kind)
    else game.score += SPARE_ITEM_SCORE
    events.push({ type: item.kind, x: item.x, y: item.y })
    return false
  })
}

/** その面で敵が現れ終わる時刻。 */
function lastSpawn(stage: number): number {
  const { waves, beams = [] } = STAGES[stage]
  return Math.max(...[...waves, ...beams].map(({ at, xs, gap }) => at + gap * (xs.length - 1)))
}

function spawn(game: Game, events: GameEvent[]) {
  const { waves, beams = [], boss } = STAGES[game.stage]
  const before = game.time - STEP
  for (const { at, kind, xs, gap, side } of waves) {
    xs.forEach((x, i) => {
      const time = at + gap * i
      // 止まる敵は、高さを互い違いにする
      if (before < time && time <= game.time) game.enemies.push(createEnemy(kind, x, side, 130 + (i % 2) * 60))
    })
  }
  for (const { at, xs, gap } of beams) {
    xs.forEach((x, i) => {
      const time = at + gap * i
      if (before < time && time <= game.time) game.beams.push({ x, age: 0 })
    })
  }
  if (game.boss || game.enemies.length > 0 || game.beams.length > 0 || game.time < lastSpawn(game.stage) + 1) return

  game.boss = createEnemy('boss', FIELD.width / 2, 1, 150)
  game.boss.hp = game.boss.maxHp = boss.hp
  game.boss.patterns = boss.phases[0]
  game.boss.timers = timersFor(boss.phases[0], 0.5)
  game.enemies.push(game.boss)
  events.push({ type: 'warning', x: FIELD.width / 2, y: 0 })
}

/** 光線を進め、終わったものを消す。 */
function shineBeams(game: Game, events: GameEvent[]) {
  for (const beam of game.beams) {
    beam.age += STEP
    if (isJustLit(beam)) events.push({ type: 'beam', x: beam.x, y: 0 })
  }
  game.beams = game.beams.filter((beam) => !isOver(beam))
}

/** 岩を、enemy の左右から count 個落とす。 */
function throwRocks(game: Game, { x, y }: Point, count: number) {
  for (let i = 0; i < count; i++) {
    const side = i % 2 ? -1 : 1
    game.enemies.push({ ...createEnemy('rock', x + side * 45, side, 0), y })
  }
}

function fire(game: Game, enemy: Enemy) {
  if (!canFire(enemy)) return
  enemy.patterns.forEach((pattern, i) => {
    const timer = enemy.timers[i]
    timer.wait -= STEP
    if (timer.wait > 0) return
    timer.wait += pattern.every
    if (!('speed' in pattern)) {
      if (pattern.shape === 'beam') game.beams.push(...beamsAt(game.player, pattern.count))
      else throwRocks(game, enemy, pattern.count)
      return
    }
    // すぐ近くからは、よけられないので撃たない
    if (isNear(enemy, game.player, 100)) return
    game.bullets.push(...bulletsOf(pattern, enemy, game.player, timer.turn++))
  })
}

function damage(enemy: Enemy, amount: number) {
  if (enemy.kind === 'boss' && enemy.age < BOSS_ENTER_SECONDS) return
  enemy.hp -= amount
  enemy.flash = 0.08
}

function hitEnemies(game: Game, events: GameEvent[]) {
  game.shots = game.shots.filter((shot) => {
    const enemy = game.enemies.find(
      (enemy) => enemy.hp > 0 && isNear(shot, enemy, ENEMIES[enemy.kind].radius + SHOT.radius),
    )
    if (enemy) damage(enemy, 1)
    return !enemy
  })
  removeDead(game, events)
}

/** 一定の間隔でボムを撃ち出し、飛んでいるボムを進めて、爆発させる。 */
function throwBombs(game: Game, events: GameEvent[]) {
  // 爆発の途中でボスを倒すと、弾やボムは片付いている
  if (game.phase !== 'playing') return
  game.fuse -= STEP
  if (game.fuse <= 0) {
    game.fuse += BOMB_SECONDS
    game.bombs.push({ x: game.player.x, y: game.player.y - 20, age: 0 })
  }
  const flying: Bomb[] = []
  const burst: Bomb[] = []
  for (const bomb of game.bombs) {
    flyBomb(bomb)
    const touches = game.enemies.some((enemy) => isNear(bomb, enemy, ENEMIES[enemy.kind].radius + BOMB_RADIUS))
    ;(touches || isBurnt(bomb) ? burst : flying).push(bomb)
  }
  game.bombs = flying
  const reach = reachOf(game.bombLevel)
  for (const bomb of burst) {
    const gone = game.bullets.filter((bullet) => isNear(bullet, bomb, reach))
    game.bullets = game.bullets.filter((bullet) => !gone.includes(bullet))
    for (const enemy of game.enemies) {
      if (isNear(enemy, bomb, reach + ENEMIES[enemy.kind].radius)) damage(enemy, BOMB_DAMAGE)
    }
    events.push({ type: 'bombed', x: bomb.x, y: bomb.y, reach, bullets: gone })
  }
  if (burst.length > 0) removeDead(game, events)
}

function removeDead(game: Game, events: GameEvent[]) {
  const { boss } = game
  // ボスはすぐには消さず、崩れるところを見せる
  const dead = game.enemies.filter((enemy) => enemy.hp <= 0 && enemy !== boss)
  if (dead.length > 0) game.enemies = game.enemies.filter((enemy) => !dead.includes(enemy))
  for (const { kind, x, y } of dead) {
    game.score += ENEMIES[kind].score
    game.kills++
    events.push({ type: 'kill', kind, x, y })
    // 岩は、左右へ飛ぶ2つのかけらに割れる
    if (kind === 'rock') {
      for (const side of [1, -1] as const) game.enemies.push({ ...createEnemy('pebble', x + side * 12, side, 0), y })
    }
    if (game.kills % KILLS_PER_ITEM === 0) {
      game.items.push({ kind: nextDrop(game), x, y })
    }
  }
  if (!boss) return
  if (boss.hp > 0) return changeBossPhase(game, boss, events)
  boss.hp = 0
  boss.flash = 0
  game.phase = 'dying'
  game.time = 0
  clearShots(game)
  game.bombs = []
  // ボスが落とした岩も、一緒に消す
  game.enemies = [boss]
  events.push({ type: 'beaten', x: boss.x, y: boss.y })
}

/** ボスの決まった場所を順に爆発させ、最後に面を終える。 */
function collapse(game: Game, events: GameEvent[]) {
  const { x, y } = game.boss!
  if (game.time >= DYING_SECONDS) {
    game.score += ENEMIES.boss.score
    game.kills++
    events.push({ type: 'kill', kind: 'boss', x, y })
    // 次の面へ進むときは、残りが1つ増えるアイテムを、ボスが落とす
    if (game.stage < STAGES.length - 1) game.items.push({ kind: 'life', x, y })
    return finishStage(game, events)
  }
  const count = Math.floor(game.time / BLAST_SECONDS)
  if (count === Math.floor((game.time - STEP) / BLAST_SECONDS)) return
  // 大きく動く角度と距離で、毎回離れた場所を選ぶ
  const [angle, distance] = [count * 2.4, 14 + ((count * 23) % 40)]
  events.push({ type: 'blast', x: x + Math.cos(angle) * distance, y: y + Math.sin(angle) * distance })
}

/** 全面クリアしたときのボーナス。残りの機体、子機の順に、1機ずつの得点を並べる。 */
export const bonusValues = ({ lives, helpers }: Pick<Game, 'lives' | 'helpers'>): number[] => [
  ...Array<number>(lives).fill(BONUS_PER_LIFE),
  ...helpers.map(() => BONUS_PER_HELPER),
]

export const sumOf = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0)

function finishStage(game: Game, events: GameEvent[]) {
  game.boss = null
  game.enemies = []
  clearShots(game)
  game.time = 0
  game.phase = game.stage < STAGES.length - 1 ? 'cleared' : 'completed'
  if (game.phase === 'completed') game.score += sumOf(bonusValues(game))
  events.push({ type: game.phase, ...game.player })
}

/** 体力を撃ち方の数で等分し、減ったら次の撃ち方に変える。 */
function changeBossPhase(game: Game, boss: Enemy, events: GameEvent[]) {
  const { phases } = STAGES[game.stage].boss
  const patterns = phases[Math.min(Math.floor((1 - boss.hp / boss.maxHp) * phases.length), phases.length - 1)]
  if (boss.patterns === patterns) return
  boss.patterns = patterns
  // 弾を消して間を置き、変わったことに気づけるようにする
  boss.timers = timersFor(patterns, 1.2)
  clearShots(game)
  events.push({ type: 'change', x: boss.x, y: boss.y })
}

/** 敵か岩にぶつかった子機だけが壊れる。弾よけにならないように、弾と光線はすり抜ける。自機に当たらない間は、子機も壊れない。 */
function hitHelpers(game: Game, events: GameEvent[]) {
  if (game.safe > 0) return
  game.helpers = game.helpers.filter((helper) => {
    if (!isCrashed(helper, game.enemies)) return true
    events.push({ type: 'lost', x: helper.x, y: helper.y })
    return false
  })
}

function hitPlayer(game: Game, events: GameEvent[]) {
  if (game.safe > 0) return
  const { player } = game
  const isHit =
    game.beams.some((beam) => isInBeam(beam, player)) ||
    game.bullets.some((bullet) => isNear(bullet, player, BULLET_RADIUS + PLAYER.radius)) ||
    // 機体どうしは、角がかすっただけでは当たらないようにする
    game.enemies.some((enemy) => isNear(enemy, player, ENEMIES[enemy.kind].radius * 0.8 + PLAYER.radius))
  if (!isHit) return
  if (game.shield) {
    // バリアが代わりに壊れ、周りの弾も消す
    game.shield = false
    game.safe = GUARDED_SECONDS
    game.bullets = game.bullets.filter((bullet) => !isNear(bullet, player, GUARDED_REACH))
    events.push({ type: 'guarded', ...player })
    return
  }
  game.lives--
  clearShots(game)
  events.push({ type: 'hurt', ...player })
  if (game.lives === 0) {
    game.phase = 'over'
    game.time = 0
    events.push({ type: 'over', ...player })
    return
  }
  game.power = Math.max(game.power - 1, 1)
  game.safe = REVIVE_SECONDS
}
