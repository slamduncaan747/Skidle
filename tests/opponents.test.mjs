import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Run } from '../src/race/Run.mjs'
import { courseByName, trainingCourse } from '../src/opponents/Courses.mjs'
import { makePersona, makeField } from '../src/opponents/Personas.mjs'
import { BotDriver } from '../src/opponents/BotDriver.mjs'
import { simulateRun, dailyField, boardAt, botRacer } from '../src/opponents/Field.mjs'
import { OBS_NAMES, OBS_SIZE, OBS_VERSION, SKI_ACTIONS, encodeObservation } from '../src/opponents/Observation.mjs'
import { PolicyDriver, checkPolicy } from '../src/opponents/PolicyDriver.mjs'
import { seededRandom } from '../src/opponents/Random.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const sprint = courseByName('sprint')
const sunridge = courseByName('sunridge')
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]

test('bots finish both courses and skill shows on the clock', () => {
  for (const course of [sprint, sunridge]) {
    const totals = (skill) =>
      [1, 2, 3, 4, 5].map((s) => {
        const r = simulateRun(course, new BotDriver(course, makePersona(s * 101, skill)))
        assert.ok(r.finished, `${course.name} skill ${skill} finished`)
        return r.total
      })
    const ace = median(totals(1)),
      novice = median(totals(0.1))
    assert.ok(ace < novice - 3, `${course.name}: ace ${ace} should beat novice ${novice} clearly`)
  }
})

test('an ace bot without mistakes clears every sprint gate', () => {
  const persona = makePersona(5, 1, { mistakeRate: 0 })
  const r = simulateRun(sprint, new BotDriver(sprint, persona))
  assert.equal(r.passed, 8)
  assert.ok(r.total < 18, 'ace sprint ' + r.total)
})

test('bots are deterministic and the daily field repeats for a date', () => {
  const a = simulateRun(sprint, new BotDriver(sprint, makePersona(42, 0.6)))
  const b = simulateRun(sprint, new BotDriver(sprint, makePersona(42, 0.6)))
  assert.equal(a.frames, b.frames)
  assert.deepEqual(a.ghost.at(-1), b.ghost.at(-1))
  const day1 = dailyField(sprint, '2026-12-20', { count: 8, ghosts: 2 })
  const again = dailyField(sprint, '2026-12-20', { count: 8, ghosts: 2 })
  const day2 = dailyField(sprint, '2026-12-21', { count: 8, ghosts: 2 })
  assert.deepEqual(day1.map((e) => [e.name, e.total]), again.map((e) => [e.name, e.total]))
  assert.notDeepEqual(day1.map((e) => e.name), day2.map((e) => e.name))
  assert.ok(day1.every((e, i) => e.bot && e.rank === i + 1 && (i === 0 || e.total >= day1[i - 1].total)))
  assert.ok(day1[0].ghost && !day1[2].ghost)
  const names = new Set(makeField(9, 40).map((p) => p.name))
  assert.equal(names.size, 40)
  const midnight = new Date('2026-12-20T00:00:00').getTime()
  assert.equal(boardAt(day1, midnight).length, 0)
  assert.equal(boardAt(day1, midnight + 864e5).length, 8)
})

test("a bot's daily result races as the game's ghost", () => {
  const [top] = dailyField(sprint, '2026-12-20', { count: 3, ghosts: 1 })
  const run = new Run(sprint, top)
  for (let i = 0; i < 240; i++) run.advance({ tuck: true })
  const echo = run.replay()
  assert.ok(echo && Number.isFinite(echo.x) && echo.z < -40)
})

test('procedural training courses are valid and rideable', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const c = trainingCourse(seed)
    assert.ok(c.length >= 380 && c.length <= 1150)
    assert.ok(c.gates.length >= 3)
    c.gates.forEach((g, i) => {
      assert.ok(Math.abs(g.x) < 12 && -g.z < c.length)
      if (i) assert.ok(g.z < c.gates[i - 1].z, 'gates run downhill in order')
    })
    assert.ok(Number.isFinite(c.getTerrainHeight(3, -c.length / 2)))
    const r = simulateRun(c, new BotDriver(c, makePersona(seed, 1, { mistakeRate: 0 })))
    assert.ok(r.finished, 'training ' + seed + ' finished')
    assert.ok(r.penalty <= 2, `ace missed ${r.penalty / 2} gates on training ${seed}`)
  }
  assert.deepEqual(trainingCourse(7).gates, courseByName('training:7').gates)
})

test('observations are finite, bounded and the right size', () => {
  assert.equal(OBS_NAMES.length, OBS_SIZE)
  const driver = new BotDriver(sunridge, makePersona(3, 0.7))
  const run = new Run(sunridge)
  while (!run.done) {
    const obs = encodeObservation(run)
    for (let i = 0; i < OBS_SIZE; i++) assert.ok(Number.isFinite(obs[i]) && Math.abs(obs[i]) <= 2.5, OBS_NAMES[i] + '=' + obs[i])
    run.advance(driver.keys(run))
  }
})

function randomPolicy(seed, hidden = 16) {
  const rand = seededRandom(seed)
  const mat = (o, i) => Array.from({ length: o }, () => Array.from({ length: i }, () => (rand() - 0.5) * 0.4))
  return {
    format: 'skidle-policy',
    obs_version: OBS_VERSION,
    obs_size: OBS_SIZE,
    n_actions: SKI_ACTIONS.length,
    frame_skip: 3,
    obs_mean: new Array(OBS_SIZE).fill(0),
    obs_std: new Array(OBS_SIZE).fill(1),
    obs_clip: 10,
    layers: [
      { weight: mat(hidden, OBS_SIZE), bias: new Array(hidden).fill(0), activation: 'tanh' },
      { weight: mat(SKI_ACTIONS.length, hidden), bias: new Array(SKI_ACTIONS.length).fill(0), activation: 'linear' },
    ],
  }
}

test('a policy file drives a racer and stale policies are refused', () => {
  const policy = randomPolicy(11)
  const r = simulateRun(sprint, new PolicyDriver(sprint, policy), 120)
  assert.ok(r.frames > 100)
  assert.throws(() => checkPolicy({ ...policy, obs_version: OBS_VERSION + 1 }), /observation v/)
  const racer = botRacer(sprint, makePersona(1, 0.5), 2)
  assert.equal(racer.player.x, 2)
  for (let i = 0; i < 60; i++) racer.tick()
  assert.ok(racer.player.z < -10)
})

// build.py inlines modules and strips `export`, so top-level names must be
// unique across everything bundled together. Check our modules can join the game.
function bundleLike(entries) {
  const seen = new Set()
  const importRe = /^import\s*\{[^}]*\}\s*from\s*['"](.+?)['"];?/gm
  const bundle = (path) => {
    if (seen.has(path)) return ''
    seen.add(path)
    const source = readFileSync(path, 'utf8')
    const deps = [...source.matchAll(importRe)].map((m) => bundle(resolve(dirname(path), m[1]))).join('')
    return deps + '\n' + source.replace(importRe, '').replace(/^export /gm, '') + '\n'
  }
  return entries.map((e) => bundle(join(root, e))).join('')
}
function assertParses(source, label) {
  const file = join(mkdtempSync(join(tmpdir(), 'skidle-')), 'bundle.mjs')
  writeFileSync(file, source)
  const check = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' })
  assert.equal(check.status, 0, label + ': ' + check.stderr)
}

test('opponent modules bundle next to the game without name clashes', () => {
  const library = ['Random', 'RacingLine', 'Personas', 'BotDriver', 'Courses', 'Field', 'Observation', 'PolicyDriver', 'arena/Broadcast']
  assertParses(bundleLike(['src/main.mjs', ...library.map((m) => `src/opponents/${m}.mjs`)]), 'game + opponents')
  assertParses(bundleLike(['src/opponents/arena/Arena.mjs']), 'arena')
})
