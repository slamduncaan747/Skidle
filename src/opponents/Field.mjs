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
    passed: run.passed,
    gates: course.gates.length,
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
 * Today's opponents for a course. Deterministic for (date, course name).
 * date: 'YYYY-MM-DD'. Each entry has `bot: true` so the UI can label it.
 * Opponents finish their runs with real physics; nothing is made up after the fact.
 * options.count     opponents in the field
 * options.ghosts    keep ghosts for the top N entries (ghosts are large)
 * options.attempts  max attempts per opponent; the best one counts
 */
export function dailyField(course, date, options = {}) {
  const { count = 30, ghosts = 5, attempts = 3 } = options
  const seed = hashSeed(date + '/' + course.name)
  const rand = seededRandom(seed)
  const midnight = new Date(date + 'T00:00:00').getTime()
  const entries = makeField(seed, count).map((persona, i) => {
    const tries = 1 + Math.floor(rand() * attempts * (0.4 + persona.skill * 0.6))
    let best = null
    for (let t = 0; t < tries; t++) {
      // Each attempt is the same person on a slightly different day.
      const attempt = makePersona(persona.seed + t * 7919, persona.skill, {
        name: persona.name,
        region: persona.region,
        color: persona.color,
      })
      const result = simulateRun(course, new BotDriver(course, attempt))
      if (!best || result.total < best.total) best = result
    }
    const playedAt = midnight + hourOfPlay(rand) * 3600e3
    return {
      id: i,
      name: persona.name,
      region: persona.region,
      color: persona.color,
      skill: persona.skill,
      bot: true,
      attempts: tries,
      playedAt,
      total: best.total,
      time: best.time,
      penalty: best.penalty,
      passed: best.passed,
      gates: best.gates,
      ghost: best.ghost,
      splits: best.splits,
    }
  })
  entries.sort((a, b) => a.total - b.total)
  entries.forEach((e, i) => {
    e.rank = i + 1
    if (i >= ghosts) delete e.ghost
  })
  return entries
}

// The board as it looks at `now`: only runs that have "happened" yet.
export function boardAt(entries, now = Date.now()) {
  return entries.filter((e) => e.playedAt <= now)
}
