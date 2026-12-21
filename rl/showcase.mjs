// Builds rl/showcase.json, the numbers behind ai.html: how the checked-in
// policy rides every course, how it compares with the scripted ace bot and the
// medal times, how it does on procedural tracks it has never seen, and the
// training curves of the runs you name.
//
//   node rl/showcase.mjs                                  (policy + eval only)
//   node rl/showcase.mjs --curve "From scratch=rl/runs/allround" \
//        --ablation "Plain PPO=rl/runs/abl-plain-s1,rl/runs/abl-plain-s2"
//
// --curve and --ablation can repeat. Each reads <run>/progress.csv from
// rl/train.py. Ablation groups list several seeds of one recipe.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { courseByName, courseCatalog, trainingTrack } from '../src/opponents/Courses.mjs'
import { BotDriver } from '../src/opponents/BotDriver.mjs'
import { makePersona } from '../src/opponents/Personas.mjs'
import { simulateRun } from '../src/opponents/Field.mjs'
import { PolicyDriver } from '../src/opponents/PolicyDriver.mjs'
import { tracks } from '../src/tracks/Tracks.mjs'
import { OBS_NAMES } from '../src/opponents/Observation.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const args = { curve: [], ablation: [], policy: 'rl/policies/allround.json', unseen: 30, out: 'rl/showcase.json' }
for (let i = 2; i < process.argv.length; i++) {
  const key = process.argv[i].replace(/^--/, '')
  const value = process.argv[++i]
  if (Array.isArray(args[key])) args[key].push(value)
  else args[key] = key === 'unseen' ? Number(value) : value
}

const policy = JSON.parse(readFileSync(join(root, args.policy), 'utf8'))
const round = (v, d = 2) => (Number.isFinite(v) ? Number(v.toFixed(d)) : null)

function rideWithPolicy(course) {
  const r = simulateRun(course, new PolicyDriver(course, policy))
  return { finished: r.finished, total: round(r.total), hits: r.hits, falls: course.lanes ? r.penalty / 2 : 0, peak: round(r.peak, 0) }
}

// The scripted ace: perfect reactions, no programmed mistakes, every route.
function rideWithAce(course) {
  const branches = course.lanes?.slice(1) ?? []
  const routes = [[], ...branches.map((l) => [l.id])]
  let best = null
  for (const take of routes)
    for (const seed of [5, 23, 37]) {
      const r = simulateRun(course, new BotDriver(course, makePersona(seed, 1, { mistakeRate: 0, take })))
      if (r.finished && (!best || r.total < best)) best = r.total
    }
  return round(best)
}

console.error('Evaluating on every track…')
const results = []
for (const def of tracks)
  for (const mirror of [false, true]) {
    const name = def.id + (mirror ? '/mirror' : '')
    if (!courseCatalog[def.id]) continue
    const course = courseByName(name)
    const ai = rideWithPolicy(course)
    results.push({
      id: name,
      name: course.name,
      tier: def.tier ?? null,
      rating: def.rating ?? null,
      medals: def.medals ?? null,
      ai,
      ace: rideWithAce(course),
    })
    console.error(`  ${course.name.padEnd(28)} AI ${ai.total}  ace ${results.at(-1).ace}`)
  }

console.error(`Unseen procedural tracks (${args.unseen})…`)
const unseen = []
for (let k = 0; k < args.unseen; k++) {
  const course = trainingTrack(4_000_000_000 + k)
  const ai = rideWithPolicy(course)
  const ace = simulateRun(course, new BotDriver(course, makePersona(5, 1, { mistakeRate: 0 })))
  unseen.push({ ai: ai.total, finished: ai.finished, hits: ai.hits, ace: round(ace.total) })
}

const speeds = [] // decisions per second, from every run read
function readCurve(dir) {
  const file = join(root, dir, 'progress.csv')
  if (!existsSync(file)) throw new Error('No progress.csv in ' + dir)
  const [head, ...rows] = readFileSync(file, 'utf8').trim().split('\n')
  const cols = head.split(',')
  const at = (row, c) => Number(row.split(',')[cols.indexOf(c)])
  speeds.push(...rows.map((r) => at(r, 'sps')))
  // About 120 points is plenty for a chart.
  const every = Math.max(1, Math.floor(rows.length / 120))
  return rows
    .filter((_, i) => i % every === 0 || i === rows.length - 1)
    .map((r) => ({ steps: at(r, 'steps'), total: round(at(r, 'mean_total')), misses: round(at(r, 'mean_misses'), 3), finish: round(at(r, 'finish_rate'), 3), ret: round(at(r, 'mean_return')) }))
}
const named = (spec) => {
  const [label, dirs] = spec.split('=')
  return { label, runs: dirs.split(',').map((d) => readCurve(d.trim())) }
}

const meta = policy.meta ?? {}
const stages = [...(meta.base?.stages ?? [])]
const showcase = {
  generated: new Date().toISOString().slice(0, 10),
  policy: {
    file: args.policy,
    obs: OBS_NAMES.length,
    actions: policy.n_actions,
    hidden: meta.hidden ?? policy.layers.slice(0, -1).map((l) => l.bias.length),
    params: policy.layers.reduce((n, l) => n + l.bias.length * (l.weight[0].length + 1), 0),
    decisionsPerSecond: 60 / (policy.frame_skip ?? 1),
    trainedSteps: (meta.base?.trained_steps ?? 0) + stages.reduce((n, s) => n + (s.trained_steps ?? 0), 0) + (meta.trained_steps ?? 0),
    command: meta.command,
  },
  results,
  unseen,
  curves: args.curve.map(named),
  ablation: args.ablation.map(named),
}
// Training throughput on this machine: the median over every update read.
showcase.sps = speeds.length ? [...speeds].sort((a, b) => a - b)[Math.floor(speeds.length / 2)] : null
writeFileSync(resolve(root, args.out), JSON.stringify(showcase))
console.error('Wrote ' + args.out)
