// Run opponents: one at a time headless (for leaderboards and ghosts) or all
// together in lockstep (for a live race on screen).
import { Run } from '../race/Run.mjs'
import { BotDriver } from './BotDriver.mjs'
import { makeField, makePersona } from './Personas.mjs'
import { hashSeed, seededRandom } from './Random.mjs'

// One full run, as fast as the CPU allows. Returns Run-compatible results:
// pass { total, ghost, splits } as `best` to `new Run(course, best)` to race it.
export function simulateRun(course, driver, maxSeconds = 600) {
  const run = new Run(course)
  driver.reset?.(run)
  const limit = maxSeconds * 60
  while (!run.done && run.frames < limit) run.advance(driver.keys(run))
  return {
    finished: !!run.done,
    total: run.total,
    time: run.time,
    penalty: run.penalty,
    bonus: run.bonus ?? 0,
    passed: run.passed,
    gates: course.gates.length,
    hits: run.crashes ?? 0, // trees and rocks
    scrapes: run.scrapes ?? 0, // walls
    short: run.short ?? 0, // gap jumps landed in the pit
    pumps: run.pumps,
    peak: run.peak,
    frames: run.frames,
    ghost: run.ghost,
    splits: run.splits,
  }
}

// A racer on screen: a driver steering its own Run, stepped each 60 Hz tick.
export class Racer {
  constructor(course, driver, info = {}) {
    this.course = course
    this.driver = driver
    this.info = info // name, color, kind ('bot' | 'rl' | 'player')
    this.restart(info.startX ?? 0)
  }
  restart(startX = 0) {
    this.run = new Run(this.course)
    const p = this.run.player
    p.x = startX
    p.y = this.course.getTerrainHeight(startX, 0)
    this.run.ghost[0] = [p.x, p.y, p.z, p.heading, p.crouch, p.edgeLean]
    this.driver.reset?.(this.run)
    this.finishedAt = null
  }
  get player() {
    return this.run.player
  }
  tick() {
    if (this.run.done) return {}
    const events = this.run.advance(this.driver.keys(this.run))
    if (this.run.done) this.finishedAt = this.run.total
    return events
  }
}

export function botRacer(course, persona, startX = 0) {
  return new Racer(course, new BotDriver(course, persona), {
    name: persona.name,
    region: persona.region,
    color: persona.color,
    skill: persona.skill,
    kind: 'bot',
    startX,
  })
}

// When during the day a casual player plays: a morning coffee bump, lunch and
// a larger evening peak. Returns hours after local midnight.
function hourOfPlay(rand) {
  const r = rand()
  const [mean, spread] = r < 0.25 ? [8, 1.5] : r < 0.5 ? [12.5, 1.2] : r < 0.9 ? [20, 2] : [rand() * 24, 6]
  const h = mean + (rand() + rand() + rand() - 1.5) * spread
  return ((h % 24) + 24) % 24
}

/**
 * Today's opponents for a course. Deterministic for (date, course).
 * date: 'YYYY-MM-DD'. Each entry has `bot: true` so the UI can label it.
 * Opponents finish their runs with real physics; nothing is made up after the fact.
 * An entry's `seed` rebuilds the exact persona of its best attempt (see
 * entryPersona), so the game can race it live and it skis the same run again.
 * options.count     opponents in the field
 * options.ghosts    keep ghosts for the top N entries (ghosts are large)
 * options.attempts  max attempts per opponent; the best one counts
 */
export function dailyField(course, date, options = {}) {
  const steps = dailyFieldSteps(course, date, options)
  let step = steps.next()
  while (!step.done) step = steps.next()
  return step.value
}

// The same field, one attempt per step, so a browser can spread the work
// over idle moments: call next() until done; the final value is the board.
export function* dailyFieldSteps(course, date, options = {}) {
  const { count = 30, ghosts = 5, attempts = 3 } = options
  const seed = hashSeed(date + '/' + (course.recordKey ?? course.name))
  const rand = seededRandom(seed)
  const midnight = new Date(date + 'T00:00:00').getTime()
  const entries = []
  const field = makeField(seed, count)
  for (let i = 0; i < field.length; i++) {
    const persona = field[i]
    const tries = 1 + Math.floor(rand() * attempts * (0.4 + persona.skill * 0.6))
    let best = null,
      bestSeed = 0,
      route = []
    for (let t = 0; t < tries; t++) {
      // Each attempt is the same person on a slightly different day.
      const attemptSeed = (persona.seed + t * 7919) >>> 0
      const driver = new BotDriver(course, entryPersona({ ...persona, seed: attemptSeed }))
      const result = simulateRun(course, driver)
      if (!best || result.total < best.total) (best = result), (bestSeed = attemptSeed), (route = driver.take)
      yield i
    }
    const playedAt = midnight + hourOfPlay(rand) * 3600e3
    entries.push({
      id: i,
      seed: bestSeed,
      name: persona.name,
      region: persona.region,
      color: persona.color,
      skill: persona.skill,
      loadout: persona.loadout,
      bot: true,
      attempts: tries,
      playedAt,
      finished: best.finished,
      total: best.total,
      time: best.time,
      penalty: best.penalty,
      passed: best.passed,
      gates: best.gates,
      hits: best.hits,
      route,
      ghost: best.ghost,
      splits: best.splits,
    })
  }
  entries.sort((a, b) => a.total - b.total)
  entries.forEach((e, i) => {
    e.rank = i + 1
    if (i >= ghosts) delete e.ghost
  })
  return entries
}

// The persona behind a board entry: same person, same attempt, same run.
export function entryPersona(entry) {
  return makePersona(entry.seed, entry.skill, {
    name: entry.name,
    region: entry.region,
    color: entry.color,
    loadout: entry.loadout,
  })
}

// The board as it looks at `now`: only runs that have "happened" yet.
export function boardAt(entries, now = Date.now()) {
  return entries.filter((e) => e.playedAt <= now)
}

const BOARD_MIN = 5 // the board never looks empty, even at dawn

export function localDay(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0')
  return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate())
}

// The board as the player sees it now: runs already done, earliest first if
// too few have happened yet.
export function visibleBoard(entries, now = Date.now()) {
  const shown = boardAt(entries, now)
  if (shown.length >= Math.min(BOARD_MIN, entries.length)) return shown
  const early = [...entries].sort((a, b) => a.playedAt - b.playedAt).slice(0, BOARD_MIN)
  return entries.filter((e) => shown.includes(e) || early.includes(e))
}

// Where a time ranks on a board, 1-based, and how many skiers that makes.
export function rankOn(board, total) {
  const ahead = board.filter((e) => e.total < total).length
  return { rank: ahead + 1, of: board.length + 1 }
}

// Three rivals around the player's level: one to chase, one close behind,
// one from the top of the board. Without a best yet, a spread around the middle.
export function pickRivals(board, best, count = 3) {
  const sorted = [...board].sort((a, b) => a.total - b.total)
  if (!sorted.length || count <= 0) return []
  const picks = []
  const add = (e) => e && !picks.includes(e) && picks.length < count && picks.push(e)
  if (best) {
    const i = sorted.findIndex((e) => e.total > best.total)
    const at = i < 0 ? sorted.length : i
    add(sorted[at - 1]) // just ahead
    add(sorted[at]) // just behind
    add(sorted[Math.min(at - 2, 2)]) // a fast one
  } else {
    for (const f of [0.15, 0.45, 0.7]) add(sorted[Math.floor(f * (sorted.length - 1))])
  }
  for (const e of sorted) add(e)
  return picks.sort((a, b) => a.total - b.total)
}
