// Race exported RL policies against a field of scripted bots, headless, using
// the exact browser code path (src/opponents/PolicyDriver.mjs).
//
//   node rl/race.mjs --policy rl/policies/allround.json            (today's track)
//   node rl/race.mjs --policy rl/runs/sprint/policy.json --course sprint
//   node rl/race.mjs --policy a.json --policy b.json --course sunridge --bots 30
//   node rl/race.mjs --policy p.json --course sprint --ghost ghost.json
//
// --ghost writes the policy's run as { total, ghost, splits }: the format the
// game keeps in localStorage, so the policy can be raced as a ghost.
import { readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname } from 'node:path'
import { courseByName } from '../src/opponents/Courses.mjs'
import { BotDriver } from '../src/opponents/BotDriver.mjs'
import { PolicyDriver } from '../src/opponents/PolicyDriver.mjs'
import { makeField } from '../src/opponents/Personas.mjs'
import { simulateRun } from '../src/opponents/Field.mjs'

function parseArgs(argv) {
  const args = { policy: [], course: 'daily', bots: 20, seed: 7, ghost: null, json: false }
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i].replace(/^--/, '')
    if (key === 'json') args.json = true
    else if (key === 'policy') args.policy.push(argv[++i])
    else args[key] = argv[++i]
  }
  return args
}

const args = parseArgs(process.argv.slice(2))
const course = courseByName(args.course)
const rows = []
for (const path of args.policy) {
  const policy = JSON.parse(readFileSync(path, 'utf8'))
  const result = simulateRun(course, new PolicyDriver(course, policy))
  const label = basename(dirname(path)) + '/' + basename(path)
  rows.push({ name: 'RL ' + label, kind: 'rl', ...result })
  if (args.ghost) {
    writeFileSync(args.ghost, JSON.stringify({ total: result.total, ghost: result.ghost, splits: result.splits }))
    console.error('Ghost written to ' + args.ghost)
  }
}
for (const persona of makeField(Number(args.seed), Number(args.bots))) {
  const result = simulateRun(course, new BotDriver(course, persona))
  rows.push({ name: persona.name, kind: 'bot', skill: persona.skill, ...result })
}
rows.sort((a, b) => a.total - b.total)
if (args.json) {
  console.log(JSON.stringify(rows.map(({ ghost, splits, ...r }) => r)))
} else {
  console.log(`${course.name}  ${course.length} m  ${course.gates.length} gates\n`)
  console.log('  #  racer                         total    time  miss  bonus  pumps   top mph')
  rows.forEach((r, i) => {
    const who = (r.kind === 'rl' ? '★ ' : '  ') + r.name + (r.kind === 'bot' ? ` (skill ${r.skill.toFixed(2)})` : '')
    console.log(
      `${String(i + 1).padStart(3)}  ${who.padEnd(28).slice(0, 28)} ${r.total.toFixed(2).padStart(7)} ${r.time.toFixed(2).padStart(7)} ${String(r.penalty / 2).padStart(5)} ${String(r.bonus).padStart(6)} ${String(r.pumps).padStart(6)} ${Math.round(r.peak).toString().padStart(9)}` +
        (r.finished ? '' : '  DNF'),
    )
  })
}
