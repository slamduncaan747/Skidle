import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { courseByName } from '../src/opponents/Courses.mjs'
import { dailyTrack, tierTracks } from '../src/tracks/Daily.mjs'
// The rotation tests follow the medium tier, the default daily course.
const tracks = tierTracks('medium')
import {
  RIVALS_SETTING_KEY,
  RIVALS_AI_POLICY,
  rivalsCacheKey,
  rivalsWanted,
  aiWanted,
  rivalsMode,
  rivalsLabel,
  nextRivalsMode,
  saveRivalsMode,
} from '../src/opponents/Settings.mjs'
import { LOCAL_POLICY_PREFIX, loadPolicy } from '../src/opponents/PolicyDriver.mjs'
import {
  COURSE_NAMES,
  arenaUrl,
  botLabSteps,
  courseStats,
  dailySchedule,
  evaluateSteps,
  parseDay,
  parseProgress,
  raceSteps,
  runCommands,
  storageReport,
  summarize,
  trainCommand,
} from '../src/admin/AdminTools.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const read = (path) => readFileSync(resolve(root, path), 'utf8')
const policy = (name) => JSON.parse(read(`rl/policies/${name}.json`))

// Runs a generator from AdminTools to the end, as the page does in slices.
function finish(steps) {
  let step
  while (!(step = steps.next()).done);
  return step.value
}

// Enough of localStorage for these tools.
class MemoryStorage {
  constructor(items = {}) {
    this.items = new Map(Object.entries(items))
  }
  get length() {
    return this.items.size
  }
  key(i) {
    return [...this.items.keys()][i] ?? null
  }
  getItem(key) {
    return this.items.has(key) ? this.items.get(key) : null
  }
  setItem(key, value) {
    this.items.set(key, String(value))
  }
  removeItem(key) {
    this.items.delete(key)
  }
}

test('players get no rivals unless this browser or the URL asks for them', () => {
  assert.equal(rivalsWanted(''), 0)
  assert.equal(rivalsWanted('', new MemoryStorage()), 0)
  assert.equal(rivalsWanted('', new MemoryStorage({ [RIVALS_SETTING_KEY]: '3' })), 3)
  assert.equal(rivalsWanted('?rivals=4'), 4)
  assert.equal(rivalsWanted('?rivals=0', new MemoryStorage({ [RIVALS_SETTING_KEY]: '3' })), 0, 'the URL wins')
  assert.equal(rivalsWanted('?rivals=40'), 6)
  assert.equal(rivalsWanted('?rivals=-2'), 0)
  assert.equal(rivalsWanted('?rivals=lots'), 0)
  const locked = { getItem: () => { throw new Error('storage disabled') } }
  assert.equal(rivalsWanted('', locked), 0)

  // Nothing on the player's side leads to the admin page.
  for (const page of ['index.html', 'Skiddle.html']) assert.doesNotMatch(read(page), /href=\W*[^"'`\s]*admin\.html/, page)
  assert.match(read('admin.html'), /noindex/)
})

test("the menu's Rivals button cycles solo, skiers and the AI, and remembers the choice", () => {
  const storage = new MemoryStorage()
  let mode = rivalsMode('', storage)
  assert.deepEqual(mode, { count: 0, ai: false }, 'rivals start off')
  const seen = []
  for (let i = 0; i < 4; i++) {
    seen.push(rivalsLabel(mode))
    mode = nextRivalsMode(mode)
  }
  assert.deepEqual(seen, ['Solo', '3 skiers', '3 + AI', 'AI only'])
  assert.deepEqual(mode, { count: 0, ai: false }, 'and back to solo')
  saveRivalsMode(storage, { count: 3, ai: true })
  assert.deepEqual(rivalsMode('', storage), { count: 3, ai: true })
  assert.deepEqual(rivalsMode('?ai=0', storage), { count: 3, ai: false }, 'the URL wins')
  assert.equal(aiWanted('?ai=1'), true)
  assert.equal(rivalsLabel({ count: 6, ai: true }), '6 skiers + AI', 'an admin count still reads well')
  assert.deepEqual(nextRivalsMode({ count: 6, ai: false }), { count: 0, ai: false })
  assert.equal(JSON.parse(read(RIVALS_AI_POLICY)).format, 'skidle-policy', 'the AI policy ships with the game')
})

test('cached boards are keyed by track and day, and grouped on the admin page', () => {
  const key = rivalsCacheKey({ recordKey: 'daily.v2.2', name: 'Widowmaker' }, '2026-12-21')
  assert.equal(key, 'skiddle.rivals.v2.daily.v2.2.2026-12-21')
  assert.equal(rivalsCacheKey({ name: 'Slalom sprint' }, '2026-12-21'), 'skiddle.rivals.v2.Slalom sprint.2026-12-21')

  const storage = new MemoryStorage({
    'skiddle.v3.surf.daily.v2.2': '{"total":44}',
    [key]: '[]',
    [LOCAL_POLICY_PREFIX + 'mine']: '{}',
    [RIVALS_SETTING_KEY]: '3',
    'someone.else': 'x',
  })
  const report = storageReport(storage)
  assert.deepEqual(report.records.map((r) => r.key), ['skiddle.v3.surf.daily.v2.2'])
  assert.deepEqual(report.rivals.map((r) => r.key), [key])
  assert.deepEqual(report.policies.map((r) => r.key), [LOCAL_POLICY_PREFIX + 'mine'])
  assert.deepEqual(report.other.map((r) => r.key), [RIVALS_SETTING_KEY])
  assert.equal(report.records[0].size, 12)
})

test('the schedule follows the game rotation, mirrored on every other lap', () => {
  // The admin schedule shows the default (medium) daily track.
  const lap = tracks.filter((t) => t.tier === 'medium').length,
    days = dailySchedule(parseDay('2026-12-20'), lap * 2 + 1)
  assert.deepEqual(
    days.map((d) => d.number),
    Array.from({ length: days.length }, (_, k) => k + 1),
  )
  assert.equal(days[0].date, '2026-12-20')
  for (const [k, day] of days.entries()) {
    // The course the admin page names is the one the game builds that day.
    const game = dailyTrack(parseDay(day.date)),
      course = courseByName(day.course)
    assert.equal(course.name, game.name, day.date)
    assert.deepEqual(course.gates.map((g) => g.x), game.gates.map((g) => g.x), day.date)
    if (k + lap < days.length) {
      assert.equal(days[k + lap].id, day.id, 'a lap runs every track once')
      assert.notEqual(days[k + lap].mirrored, day.mirrored, 'and the next lap is mirrored')
    }
  }
  assert.equal(new Set(days.slice(0, lap).map((d) => d.id)).size, lap, 'every track once a lap')
})

test('every course the admin page offers loads, with its contents counted', () => {
  assert.equal(new Set(COURSE_NAMES).size, COURSE_NAMES.length)
  for (const day of dailySchedule(parseDay('2026-12-20'), tracks.length * 2)) assert.ok(COURSE_NAMES.includes(day.course), day.course)
  for (const name of COURSE_NAMES) {
    const course = courseByName(name)
    const stats = courseStats(course)
    assert.equal(stats.gates, course.gates.length, name)
    assert.equal(stats.length, course.length, name)
    for (const [k, v] of Object.entries(stats)) if (k !== 'name') assert.ok(Number.isInteger(v) && v >= 0, `${name} ${k}`)
  }
})

test('training commands use only flags rl/train.py accepts, quoted for zsh', () => {
  const flags = new Set(read('rl/train.py').match(/add_argument\("(--[\w-]+)"/g).map((m) => m.slice(14, -1)))
  const used = (command) => command.match(/ --[\w-]+/g).map((f) => f.trim())

  const command = trainCommand({
    name: 'allround',
    courses: [['corduroy', 1], ['comet', 2], ['trail', 10], ['daily', 0]],
    steps: '15e6',
    demos: 600,
    bcEpochs: 10,
    strict: 0.15,
    seed: 2,
    envs: 96,
    workers: 6,
    hidden: '128,128',
    reward: '{"steer_change": 0.01}',
  })
  assert.equal(
    command,
    "python rl/train.py --name allround --courses 'corduroy,comet*2,trail*10' --steps 15e6 --envs 96 --workers 6 --demos 600 --bc-epochs 10 --strict 0.15 --reward '{\"steer_change\": 0.01}' --seed 2",
  )
  for (const flag of used(command)) assert.ok(flags.has(flag), flag)

  // Defaults stay out, and --bc-epochs only comes with demos.
  const plain = trainCommand({ name: 'sprint', courses: [['sprint', 1]], steps: '2e6', demos: 0, bcEpochs: 10, strict: 0.25, seed: 1, envs: 32, init: 'rl/policies/sprint.pt' })
  assert.equal(plain, 'python rl/train.py --name sprint --courses sprint --steps 2e6 --init rl/policies/sprint.pt')
  assert.match(trainCommand({ name: 'x', courses: [], reward: `{"note": "it's"}` }), /--reward "\{\\"note\\": \\"it's\\"\}"/)

  // The recipes recorded in the checked-in policies replay with today's flags.
  for (const name of ['allround', 'sprint']) {
    const { meta } = policy(name)
    for (const recipe of [meta.command, meta.base?.command].filter(Boolean)) {
      assert.match(recipe, /^python rl\/train\.py /, name)
      for (const flag of used(recipe)) assert.ok(flags.has(flag), `${name} ${flag}`)
    }
  }
})

test('follow-up commands and arena links use options their tools read', () => {
  const evaluateFlags = read('rl/evaluate.py').match(/add_argument\("(--[\w-]+)"/g).map((m) => m.slice(14, -1))
  const raceSource = read('rl/race.mjs')
  const commands = runCommands('allround', 'moonlight')
  for (const flag of commands.evaluate.match(/ --[\w-]+/g)) assert.ok(evaluateFlags.includes(flag.trim()), flag)
  for (const flag of commands.race.match(/ --[\w-]+/g)) {
    const key = flag.trim().slice(2)
    assert.ok(raceSource.includes(`args.${key}`) || raceSource.includes(`'${key}'`), flag)
  }
  assert.match(commands.race, /--course moonlight/)
  assert.match(commands.keep, /rl\/runs\/allround\/best\.json rl\/policies\/allround\.json/)

  assert.equal(arenaUrl({ course: 'daily', bots: 7, field: 'top', cam: 'auto', start: 'mass', hud: true, tags: true, slow: 1 }), 'arena.html')
  const url = arenaUrl({
    course: 'hairpin-wall/mirror',
    bots: 4,
    field: 'spread',
    policies: ['rl/policies/allround.json', 'local:mine'],
    seed: '2026-12-21',
    cam: 'heli',
    hud: false,
    play: true,
  })
  assert.equal(url, 'arena.html?course=hairpin-wall/mirror&bots=4&field=spread&policy=rl/policies/allround.json,local:mine&seed=2026-12-21&cam=heli&hud=0&play=1')
  const arena = read('src/opponents/arena/Arena.mjs')
  for (const key of new URL(url, 'http://x/').searchParams.keys()) assert.ok(arena.includes(`params.get('${key}')`), key)
})

test('training curves read rl/train.py progress files', () => {
  const rows = parseProgress('update,steps,mean_total,finish_rate\n1,6144,51.5,0\n2,12288,48.25,0.5\n\n')
  assert.deepEqual(rows, [
    { update: 1, steps: 6144, mean_total: 51.5, finish_rate: 0 },
    { update: 2, steps: 12288, mean_total: 48.25, finish_rate: 0.5 },
  ])
  assert.deepEqual(parseProgress(''), [])
  // The columns the page charts are the ones train.py writes.
  const header = read('rl/train.py').match(/log\.writerow\(\[([^\]]+)\]\)/)[1]
  for (const column of ['steps', 'mean_total', 'mean_misses', 'finish_rate', 'mean_return', 'entropy', 'sps'])
    assert.ok(header.includes(`"${column}"`), column)
  const charted = read('src/admin/Admin.mjs')
  for (const column of ['mean_total', 'mean_misses', 'finish_rate', 'mean_return', 'entropy', 'sps']) assert.ok(charted.includes(`'${column}'`), column)
})

test('policies added in this browser load by name', async () => {
  const storage = new MemoryStorage({ [LOCAL_POLICY_PREFIX + 'mine']: JSON.stringify({ meta: { name: 'mine' } }) })
  assert.deepEqual(await loadPolicy('local:mine', storage), { meta: { name: 'mine' } })
  await assert.rejects(loadPolicy('local:gone', storage), /No policy named gone/)
})

test('the bot lab, evaluate and race tabs give the numbers the scripts do', () => {
  const sprint = courseByName('sprint')
  const lab = finish(botLabSteps(sprint, { skill: 1, count: 3, seed: 5, mistakes: false }))
  assert.equal(lab.length, 3)
  assert.ok(lab.every((r) => r.finished && r.misses === 0 && r.traits.mistakeRate === 0))
  const summary = summarize(lab)
  assert.equal(summary.runs, 3)
  assert.equal(summary.finished, 1)
  assert.equal(summary.missRate, 0)
  assert.equal(summary.best, Math.min(...lab.map((r) => r.total)))
  assert.ok(summary.mph > 20 && summary.mph < 120, String(summary.mph))

  const route = finish(botLabSteps(courseByName('hairpin-wall'), { skill: 0.9, count: 2, seed: 3, take: [] }))
  assert.ok(route.every((r) => r.route.length === 0), 'a forced route sticks')

  const allround = policy('allround')
  const evaluated = finish(evaluateSteps(allround, ['sprint'], 2))
  assert.deepEqual(evaluated.map((r) => r.id), ['sprint', 'trail:4000000000', 'trail:4000000001'])
  assert.deepEqual(evaluated.map((r) => r.unseen), [false, true, true])
  assert.ok(evaluated[0].finished && evaluated[0].misses === 0 && evaluated[0].total < 18, String(evaluated[0].total))

  const race = finish(raceSteps(sprint, [{ name: 'allround', policy: allround }], 4, 'test'))
  assert.equal(race.length, 5)
  assert.equal(race.filter((r) => r.kind === 'rl').length, 1)
  for (let i = 1; i < race.length; i++) assert.ok(race[i - 1].total <= race[i].total)
  const again = finish(raceSteps(sprint, [], 4, 'test'))
  assert.deepEqual(
    again.map((r) => r.name),
    race.filter((r) => r.kind === 'bot').map((r) => r.name),
    'the same seed gives the same field',
  )
})
