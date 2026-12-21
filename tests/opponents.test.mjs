import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { runInThisContext } from 'node:vm'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Run } from '../src/race/Run.mjs'
import { courseByName, courseCatalog, trainingCourse, trainingTrack } from '../src/opponents/Courses.mjs'
import { makePersona, makeField } from '../src/opponents/Personas.mjs'
import { BotDriver } from '../src/opponents/BotDriver.mjs'
import { simulateRun, dailyField, boardAt, botRacer, entryPersona, pickRivals, rankOn, visibleBoard } from '../src/opponents/Field.mjs'
import { tracks } from '../src/tracks/Tracks.mjs'
import { OBS_NAMES, OBS_SIZE, OBS_VERSION, SKI_ACTIONS, encodeObservation } from '../src/opponents/Observation.mjs'
import { PolicyDriver, checkPolicy } from '../src/opponents/PolicyDriver.mjs'
import { seededRandom } from '../src/opponents/Random.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const sprint = courseByName('sprint')
const sunridge = courseByName('sunridge')
const foxRun = courseByName('corduroy')
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]

test('bots finish every kind of course and skill shows on the clock', () => {
  for (const course of [sprint, sunridge, foxRun]) {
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

test('an ace bot rides every daily track both ways on any route, barely touching a tree or rock', () => {
  let runs = 0,
    hits = 0
  for (const def of tracks)
    for (const mirror of ['', '/mirror']) {
      const course = courseByName(def.id + mirror)
      // Main only, each branch alone, and every branch that can be ridden together.
      const branches = course.lanes.slice(1)
      const all = branches.filter((l, k) => branches.slice(0, k).every((o) => o.to < l.from || l.to < o.from))
      const routes = [[], ...branches.map((l) => [l.id]), all.map((l) => l.id)]
      for (const take of routes)
        for (const seed of [5, 23, 37]) {
          const driver = new BotDriver(course, makePersona(seed, 1, { mistakeRate: 0, take }))
          const r = simulateRun(course, driver)
          const via = `${course.name} via ${take.join('+') || 'main'} (#${seed})`
          assert.ok(r.finished, via + ' finished')
          assert.equal(r.penalty, 0, `${via}: ${r.penalty / 2} misses`)
          assert.equal(r.short, 0, via + ' landed in a pit')
          assert.ok(r.hits <= 2, `${via}: ${r.hits} trees or rocks`)
          runs++
          hits += r.hits
        }
    }
  // Widowmaker's rock garden catches an ace now and then; nothing else should.
  assert.ok(hits / runs < 0.2, `${hits} hits in ${runs} runs`)
  for (const name of ['comet', 'sunridge']) {
    const course = courseByName(name)
    const r = simulateRun(course, new BotDriver(course, makePersona(5, 1, { mistakeRate: 0 })))
    assert.equal(r.penalty, 0, name)
  }
})

test('bots who know the hill chase bonus gates and stand up in the moguls', () => {
  const ride = (course, overrides) => {
    const driver = new BotDriver(course, makePersona(5, 1, { mistakeRate: 0, ...overrides }))
    const run = new Run(course)
    let stiff = 0
    while (!run.done) if (run.advance(driver.keys(run)).message === 'Too stiff for the bumps') stiff++
    return { run, stiff, driver }
  }
  // The daily tracks have no bonus gates now; a procedural trail does.
  const trail = courseByName('trail:65')
  const chase = ride(trail, { line: { bonus: true } }),
    skip = ride(trail, { line: { bonus: false } })
  assert.equal(chase.run.penalty, 0)
  assert.ok(chase.driver.line.bonus.length >= 2 && chase.run.bonus > skip.run.bonus, `bonus ${chase.run.bonus} vs ${skip.run.bonus}`)
  assert.ok(chase.run.total < skip.run.total, `chasing bonuses pays: ${chase.run.total} vs ${skip.run.total}`)
  // No daily track has mogul fields now; a procedural trail does.
  const widow = courseByName('trail:70')
  const stand = ride(widow, { bumps: true, take: [] }),
    stiff = ride(widow, { bumps: false, take: [] })
  assert.equal(stand.stiff, 0)
  assert.ok(stiff.stiff > 0 && stand.run.total < stiff.run.total, `moguls: ${stand.run.total} vs ${stiff.run.total}`)
})

test('a bot carried past a branch rides on down the lane it is in', () => {
  // Knock an ace planning Big Gap on Kicker Canyon back onto the main run
  // just after Big Gap branches off.
  const course = courseByName('kicker-canyon')
  const cave = course.lanes.find((l) => l.id === 'biggap'),
    main = course.lanes.find((l) => l.id === 'main')
  const plan = [cave.id],
    at = cave.from + 40
  const driver = new BotDriver(course, makePersona(23, 1, { mistakeRate: 0, take: plan }))
  const run = new Run(course)
  driver.reset(run)
  while (-run.player.z < at) run.advance(driver.keys(run))
  assert.ok(Math.abs(run.player.x - course.laneX(main, at)) > 8, 'the ace was on its way into Big Gap')
  run.player.x = course.laneX(main, at)
  while (!run.done) run.advance(driver.keys(run))
  // The knock costs the gate right after it at most, not the rest of the run.
  assert.ok(run.done && run.penalty <= 2, run.penalty / 2 + ' gates lost after the knock')
  assert.deepEqual(driver.take, [], 'rode on down the main run')
  driver.reset()
  assert.deepEqual(driver.take, plan, 'a new run starts from the plan')
})

test('without gates, mistakes happen at the trees and rocks', () => {
  const glade = courseByName('larch-woods')
  const ride = (skill, mistakes) =>
    [1, 2, 3, 4, 5, 6].map((s) => {
      const driver = new BotDriver(glade, makePersona(s * 31, skill, mistakes ? {} : { mistakeRate: 0 }))
      return { ...simulateRun(glade, driver), mistakes: driver.mistakes }
    })
  const sum = (rows, key) => rows.reduce((a, r) => a + r[key], 0)
  const careful = ride(0.3, false),
    usual = ride(0.3, true),
    ace = ride(1, true)
  assert.equal(sum(careful, 'mistakes'), 0)
  assert.ok(sum(usual, 'mistakes') > 3, 'casual skiers make mistakes in the trees')
  assert.ok(sum(usual, 'hits') > sum(careful, 'hits'), `mistakes cost trees: ${sum(usual, 'hits')} vs ${sum(careful, 'hits')}`)
  assert.ok(sum(usual, 'hits') > sum(ace, 'hits'), `aces hit fewer trees: ${sum(ace, 'hits')} vs ${sum(usual, 'hits')}`)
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
  assert.equal(visibleBoard(day1, midnight).length, 5, 'the board never looks empty')
})

test('a board entry skis its run again, frame for frame, as a live rival', () => {
  const board = dailyField(foxRun, '2026-12-20', { count: 6, ghosts: 0 })
  for (const e of [board[0], board.at(-1)]) {
    const racer = botRacer(foxRun, entryPersona(e))
    while (!racer.run.done) racer.tick()
    assert.equal(racer.run.total, e.total, e.name)
  }
  assert.equal(rankOn(board, board[2].total - 0.01).rank, 3)
  assert.equal(rankOn(board, 0).of, board.length + 1)
  const picks = pickRivals(board, { total: board[3].total + 0.01 }, 3)
  assert.equal(picks.length, 3)
  assert.ok(picks.includes(board[3]) && picks.includes(board[4]), 'one just ahead, one just behind')
  assert.equal(new Set(pickRivals(board, null, 3)).size, 3)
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

test('procedural training tracks are valid daily-style tracks an ace rides clean', () => {
  const seen = { bonus: 0, moguls: 0, side: 0, drop: 0, branch: 0 }
  let misses = 0
  for (let seed = 1; seed <= 40; seed++) {
    const c = trainingTrack(seed)
    assert.ok(c.lanes && c.gates.every((g) => g.rings.length >= 1))
    seen.bonus += c.bonus.length
    seen.moguls += c.def.moguls.length
    seen.side += c.jumps.filter((j) => j.width).length
    seen.drop += c.jumps.filter((j) => j.kind === 'drop').length
    seen.branch += c.lanes.length - 1
    const r = simulateRun(c, new BotDriver(c, makePersona(seed, 1, { mistakeRate: 0 })))
    assert.ok(r.finished, 'trail ' + seed + ' finished')
    misses += r.penalty / 2
  }
  assert.ok(misses <= 1, `an ace missed ${misses} gates on 40 trails`)
  for (const [k, n] of Object.entries(seen)) assert.ok(n >= 5, `trails need ${k}: ${n}`)
  assert.deepEqual(trainingTrack(7).def, courseByName('trail:7').def)
  for (const def of tracks) for (const name of [def.id, def.id + '/mirror']) assert.ok(name in courseCatalog, name)
})

test('observations are finite, bounded and the right size', () => {
  assert.equal(OBS_NAMES.length, OBS_SIZE)
  assert.equal(new Set(OBS_NAMES).size, OBS_SIZE)
  for (const course of [sunridge, courseByName('comet'), courseByName('hairpin-wall/mirror'), trainingTrack(3)]) {
    const driver = new BotDriver(course, makePersona(3, 0.7))
    const run = new Run(course)
    while (!run.done) {
      const obs = encodeObservation(run)
      for (let i = 0; i < OBS_SIZE; i++)
        assert.ok(Number.isFinite(obs[i]) && Math.abs(obs[i]) <= 2.5, course.name + ' ' + OBS_NAMES[i] + '=' + obs[i])
      run.advance(driver.keys(run))
    }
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

test('the checked-in policies match the game and ride the sprint clean', () => {
  // Change Observation.mjs and these must be retrained (see rl/README.md).
  for (const name of ['sprint', 'allround']) {
    const policy = JSON.parse(readFileSync(join(root, 'rl/policies', name + '.json'), 'utf8'))
    checkPolicy(policy)
    const r = simulateRun(sprint, new PolicyDriver(sprint, policy))
    assert.ok(r.finished && r.penalty === 0, `${name}: ${r.penalty / 2} misses`)
    assert.ok(r.total < 18, `${name}: ${r.total}`)
  }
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
  const library = ['Random', 'RacingLine', 'Personas', 'BotDriver', 'Courses', 'Field', 'Observation', 'PolicyDriver', 'Rivals', 'AiRival', 'arena/Broadcast']
  assertParses(bundleLike(['src/main.mjs', ...library.map((m) => `src/opponents/${m}.mjs`)]), 'game + opponents')
  assertParses(bundleLike(['src/opponents/arena/Arena.mjs']), 'arena')
})

test('the AI rival skis the same time every run and reports the result', async () => {
  // AiRival draws with Three.js, which the game loads as a global script.
  if (!globalThis.THREE) runInThisContext(readFileSync(join(root, 'vendor/three.min.js'), 'utf8'))
  const { aiResultLine, aiTime, AI_POLICY_URL } = await import('../src/opponents/AiRival.mjs')
  const policy = JSON.parse(readFileSync(join(root, AI_POLICY_URL), 'utf8'))
  const t = aiTime(sprint, policy)
  assert.ok(Number.isFinite(t) && t < 25, 'the AI finishes the sprint: ' + t)
  assert.equal(aiTime(sprint, policy), t, 'greedy and deterministic')
  assert.match(aiResultLine(t - 1, t), /^You beat Glider \(AI\) by 1\.00 s$/)
  assert.match(aiResultLine(t + 0.5, t), /beat you by 0\.50 s/)
  assert.equal(aiResultLine(t, null), null)
})
