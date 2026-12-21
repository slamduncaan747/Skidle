// The work behind admin.html, kept free of the DOM so tests run it in Node.
// Everything slow is a generator: the page calls next() in short slices and
// stays responsive; the final value is the result.
import { courseByName, courseCatalog } from '../opponents/Courses.mjs'
import { dailyPick } from '../tracks/Daily.mjs'
import { makePersona, makeField } from '../opponents/Personas.mjs'
import { BotDriver } from '../opponents/BotDriver.mjs'
import { simulateRun, localDay } from '../opponents/Field.mjs'
import { PolicyDriver } from '../opponents/PolicyDriver.mjs'
import { hashSeed } from '../opponents/Random.mjs'

// Every fixed course: the daily tracks both ways, then Comet, Sunridge, Sprint.
export const COURSE_NAMES = [
  ...Object.keys(courseCatalog).filter((n) => !['sunridge', 'sprint', 'comet'].includes(n)),
  'comet',
  'sunridge',
  'sprint',
]
// Procedural tracks a trained policy cannot have seen (as rl/evaluate.py).
export const UNSEEN_SEED = 4_000_000_000
export const MPH = 2.236936

// 'YYYY-MM-DD' to a local Date at midnight.
export function parseDay(text) {
  const [y, m, d] = String(text).split('-').map(Number)
  return new Date(y, m - 1, d)
}

// Which track runs on each day, from `from` for `days` days.
export function dailySchedule(from = new Date(), days = 14) {
  return Array.from({ length: days }, (_, k) => {
    const date = new Date(from.getFullYear(), from.getMonth(), from.getDate() + k)
    const pick = dailyPick(date)
    return {
      date: localDay(date),
      number: pick.number,
      id: pick.def.id,
      name: pick.def.name,
      mirrored: pick.mirrored,
      course: pick.def.id + (pick.mirrored ? '/mirror' : ''),
    }
  })
}

// What is on a course, for tables and cards.
export function courseStats(course) {
  const jumps = course.jumps ?? []
  return {
    name: course.name,
    length: course.length,
    gates: course.gates.length,
    branches: course.lanes ? course.lanes.length - 1 : 0,
    bonus: course.bonus?.length ?? 0,
    airBonus: (course.bonus ?? []).filter((b) => b.air).length,
    moguls: course.def?.moguls?.length ?? 0,
    kickers: jumps.filter((j) => j.kind !== 'drop' && !j.width && !j.gap).length,
    sideHits: jumps.filter((j) => j.width).length,
    gaps: jumps.filter((j) => j.gap).length,
    drops: jumps.filter((j) => j.kind === 'drop').length,
    trees: course.trees?.length ?? 0,
    pads: course.pads?.length ?? 0,
  }
}

// One row per run, whoever drove it.
function runRow(course, result, extra = {}) {
  return {
    course: course.name,
    length: course.length,
    ...extra,
    finished: result.finished,
    total: result.total,
    time: result.time,
    misses: result.penalty / 2,
    gates: result.gates,
    hits: result.hits ?? 0,
    bonus: result.bonus ?? 0,
    peak: result.peak,
    mph: result.finished ? (course.length / result.time) * MPH : 0,
  }
}

const median = (xs) => {
  if (!xs.length) return NaN
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]
}

// Headline numbers for a set of rows.
export function summarize(rows) {
  const done = rows.filter((r) => r.finished)
  const totals = done.map((r) => r.total)
  const gates = rows.reduce((a, r) => a + r.gates, 0)
  return {
    runs: rows.length,
    finished: rows.length ? done.length / rows.length : 0,
    best: totals.length ? Math.min(...totals) : NaN,
    median: median(totals),
    missRate: gates ? rows.reduce((a, r) => a + r.misses, 0) / gates : 0,
    bonus: rows.length ? rows.reduce((a, r) => a + r.bonus, 0) / rows.length : 0,
    hits: rows.length ? rows.reduce((a, r) => a + (r.hits ?? 0), 0) / rows.length : 0,
    mph: done.length ? done.reduce((a, r) => a + r.mph, 0) / done.length : 0,
  }
}

// The traits that make a persona ride the way it does.
export function personaTraits(p) {
  return {
    skill: p.skill,
    interval: p.interval,
    delay: p.delay,
    links: p.links,
    pumps: p.pumps,
    bumps: p.bumps,
    bonus: p.line.bonus,
    mistakeRate: p.mistakeRate,
    cut: p.line.cut,
    margin: p.line.margin,
  }
}

/**
 * Bot lab: `count` bots of one skill on one course.
 * options: { skill, count, seed, mistakes (false = mistake-free), take }
 */
export function* botLabSteps(course, options = {}) {
  const { skill = 0.7, count = 12, seed = 1, mistakes = true, take } = options
  const rows = []
  for (let k = 0; k < count; k++) {
    const overrides = mistakes ? {} : { mistakeRate: 0 }
    if (take) overrides.take = take
    const persona = makePersona((seed + k * 7919) >>> 0, skill, overrides)
    const driver = new BotDriver(course, persona)
    const result = simulateRun(course, driver)
    rows.push(runRow(course, result, { name: persona.name, seed: persona.seed, route: driver.take, traits: personaTraits(persona) }))
    yield k + 1
  }
  return rows
}

/**
 * Greedy runs of a policy on named courses and `unseen` procedural tracks.
 * kind: 'trail' (daily-style) or 'training' (slalom-style).
 */
export function* evaluateSteps(policy, names, unseen = 0, kind = 'trail') {
  const all = [...names, ...Array.from({ length: unseen }, (_, i) => `${kind}:${UNSEEN_SEED + i}`)]
  const rows = []
  for (const [i, name] of all.entries()) {
    const course = courseByName(name)
    const result = simulateRun(course, new PolicyDriver(course, policy))
    rows.push(runRow(course, result, { id: name, unseen: i >= names.length }))
    yield i + 1
  }
  return rows
}

/**
 * One course, policies against a field of bots (as rl/race.mjs).
 * entrants: [{ name, policy }]. The field is the same for the same seed text.
 */
export function* raceSteps(course, entrants, bots = 20, seed = 'race') {
  const rows = []
  for (const e of entrants) {
    rows.push(runRow(course, simulateRun(course, new PolicyDriver(course, e.policy)), { name: e.name, kind: 'rl' }))
    yield rows.length
  }
  for (const persona of makeField(hashSeed(String(seed)), bots)) {
    const driver = new BotDriver(course, persona)
    rows.push(runRow(course, simulateRun(course, driver), { name: persona.name, kind: 'bot', skill: persona.skill, route: driver.take }))
    yield rows.length
  }
  return rows.sort((a, b) => a.total - b.total)
}

// Quote a shell word for bash or zsh. `*` is quoted too: zsh refuses an unmatched glob.
const shellQuote = (text) => {
  const t = String(text)
  if (/^[\w@%+=:,./-]+$/.test(t)) return t
  if (!t.includes("'")) return "'" + t + "'"
  return '"' + t.replace(/(["\\$`])/g, '\\$1') + '"'
}

/**
 * The training command for the options in the admin form.
 * o: { name, courses: [[name, weight]], steps, demos, bcEpochs, strict, seed, envs, workers, init, hidden, reward }
 */
export function trainCommand(o) {
  const courses = o.courses
    .filter(([, w]) => w > 0)
    .map(([n, w]) => (w === 1 ? n : `${n}*${w}`))
    .join(',')
  const args = ['python', 'rl/train.py', '--name', o.name || 'run', '--courses', courses || 'sprint']
  const add = (flag, value, skip) => {
    if (value !== undefined && value !== null && value !== '' && value !== skip) args.push(flag, String(value))
  }
  add('--steps', o.steps)
  add('--envs', o.envs, 32)
  add('--workers', o.workers)
  add('--demos', o.demos, 0)
  if (o.demos) add('--bc-epochs', o.bcEpochs, 8)
  add('--strict', o.strict, 0.25)
  add('--hidden', o.hidden, '128,128')
  add('--init', o.init)
  add('--reward', o.reward && o.reward !== '{}' ? o.reward : null)
  add('--seed', o.seed, 1)
  return args.map(shellQuote).join(' ')
}

// The follow-up commands for a run folder.
export function runCommands(name, course = 'corduroy') {
  const path = `rl/runs/${name}/policy.json`
  return {
    evaluate: `python rl/evaluate.py ${path} --unseen 30`,
    race: `node rl/race.mjs --policy ${path} --course ${course} --bots 20`,
    tensorboard: 'tensorboard --logdir rl/runs',
    keep: `cp rl/runs/${name}/best.json rl/policies/${name}.json && cp rl/runs/${name}/best.pt rl/policies/${name}.pt`,
  }
}

/**
 * arena.html with options. o: { course, bots, field, policies: [], seed,
 * cam, start, hud, tags, slow, play }. Defaults are left out of the URL.
 */
export function arenaUrl(o, base = 'arena.html') {
  const q = new URLSearchParams()
  const set = (k, v, skip) => {
    if (v !== undefined && v !== null && v !== '' && v !== skip) q.set(k, String(v))
  }
  set('course', o.course, 'daily')
  set('bots', o.bots, 7)
  set('field', o.field, 'top')
  if (o.policies?.length) q.set('policy', o.policies.join(','))
  set('seed', o.seed)
  set('cam', o.cam, 'auto')
  set('start', o.start, 'mass')
  if (o.hud === false) q.set('hud', '0')
  if (o.tags === false) q.set('tags', '0')
  set('slow', o.slow, 1)
  if (o.play) q.set('play', '1')
  const s = q.toString().replace(/%2F/g, '/').replace(/%2C/g, ',').replace(/%3A/g, ':')
  return s ? `${base}?${s}` : base
}

// Training progress written by rl/train.py (rl/runs/<name>/progress.csv).
export function parseProgress(text) {
  const lines = String(text).trim().split(/\r?\n/)
  const head = lines.shift()?.split(',') ?? []
  return lines
    .map((line) => Object.fromEntries(line.split(',').map((v, i) => [head[i], Number(v)])))
    .filter((row) => Number.isFinite(row.steps))
}

// The localStorage keys the game and these tools use, grouped for the settings tab.
export function storageReport(storage) {
  const out = { records: [], rivals: [], policies: [], other: [] }
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i)
    if (!key?.startsWith('skiddle.')) continue
    const size = (storage.getItem(key) ?? '').length
    const bucket = key.startsWith('skiddle.rivals.')
      ? 'rivals'
      : key.startsWith('skiddle.admin.policy.')
        ? 'policies'
        : /^skiddle\.v\d+\.surf\./.test(key)
          ? 'records'
          : 'other'
    out[bucket].push({ key, size })
  }
  for (const list of Object.values(out)) list.sort((a, b) => a.key.localeCompare(b.key))
  return out
}
