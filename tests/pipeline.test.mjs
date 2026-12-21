import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileStore } from '../server/stores/file.mjs'
import { analyzeDay } from '../pipeline/lib/analyze.mjs'
import { caption } from '../pipeline/lib/caption.mjs'
import { folderBucket, publishPackage } from '../pipeline/lib/storage.mjs'
import { simulateDay } from '../pipeline/simulate.mjs'
import { runDaily } from '../pipeline/daily.mjs'
import { reelIndex } from '../server/reels.mjs'
import { dailyCourse, dateKeyForPuzzle } from '../src/daily/Daily.mjs'

const DATE = '2026-12-20'

async function day(players) {
  const store = fileStore()
  await simulateDay(store, { date: DATE, players })
  const runs = await store.runsForDay(1)
  return { store, runs, players: await store.playersByIds([...new Set(runs.map((r) => r.player_id))]) }
}

test('a day is analysed from replays into stats and a cast', async () => {
  const { runs, players } = await day(30)
  const { stats, cast } = analyzeDay({ day: 1, runs, players })
  assert.equal(stats.players, 30)
  assert.equal(cast.length, 30)
  assert.equal(stats.runs, runs.length)
  assert.deepEqual(cast.map((c) => c.rank), [...Array(30)].map((_, i) => i + 1))
  assert.ok(cast.every((c, i) => i === 0 || c.totalMs >= cast[i - 1].totalMs))
  assert.equal(stats.bestMs, cast[0].totalMs)
  // Expectations come from the course, so track redesigns don't break this.
  const course = dailyCourse(DATE)
  assert.equal(stats.track.name, course.name)
  assert.equal(stats.gates.length, course.gates.length)
  assert.deepEqual(stats.gates.map((g) => g.rings), course.gates.map((g) => g.rings.length))
  assert.deepEqual(stats.lines.map((l) => l.name), course.lanes.slice(1).map((l) => l.name))
  assert.ok(stats.lines.some((l) => l.players > 0), 'some bots take a shortcut')
  assert.ok(stats.topSpeedMph > 30 && stats.topSpeedMph < 120)
  assert.equal(stats.histogram.counts.reduce((a, b) => a + b, 0), 30)
  // Crashes are counted by the course's named sections.
  const zones = new Set(course.def.zones.map(([, name]) => name).concat('Finish'))
  assert.ok(stats.crashZones.every((z) => zones.has(z.zone) && z.players <= 30), 'crash zones')
  assert.ok(stats.cleanPct >= 0 && stats.cleanPct <= 100)
  assert.ok(stats.crashPct >= 0 && stats.scrapePct >= 0)
  assert.equal(stats.newPlayers, 30)
  assert.deepEqual(stats.warnings, [])
})

test('runs that no longer replay are dropped with a warning', async () => {
  const { runs, players } = await day(5)
  const tampered = runs.map((r, i) => (i === 0 ? { ...r, frames: r.frames + 1, fingerprint: 'deadbeef' } : r))
  const { stats } = analyzeDay({ day: 1, runs: tampered, players })
  assert.equal(stats.countedRuns, runs.length - 1)
  assert.equal(stats.warnings.length, 2)
})

test('captions only state real numbers', async () => {
  const { runs, players } = await day(12)
  const { stats } = analyzeDay({ day: 1, runs, players })
  const text = caption(stats)
  assert.match(text, new RegExp(`Skiddle #1 · ${dailyCourse(DATE).name} · 12 skiers`))
  assert.match(text, /% took |Nobody took /)
  assert.match(text, new RegExp(stats.leaderboard[0].alias))
  assert.match(text, /Median time/)
  const empty = caption(analyzeDay({ day: 1, runs: [], players: [] }).stats)
  assert.match(empty, /Be the first down/)
  assert.doesNotMatch(empty, /NaN|undefined|null/)
})

test('crevasse days count falls and name the secret line once someone finds it', async () => {
  // The first day whose medium track has a crevasse.
  let date
  for (let n = 1; n <= 60 && !date; n++)
    if (dailyCourse(dateKeyForPuzzle(n)).jumps.some((j) => j.crevasse)) date = dateKeyForPuzzle(n)
  if (!date) return
  const course = dailyCourse(date)
  const store = fileStore()
  const { day: n } = await simulateDay(store, { date, players: 20 })
  const runs = await store.runsForDay(n)
  const players = await store.playersByIds([...new Set(runs.map((r) => r.player_id))])
  const { stats } = analyzeDay({ day: n, runs, players })
  assert.ok(stats.crevassePct >= 0 && stats.crevassePct <= 100)
  const secret = stats.lines.find((l) => l.secret)
  assert.equal(secret?.name, course.lanes.find((l) => l.secret)?.name)
  const text = caption(stats)
  assert.match(text, secret.players ? new RegExp(`found the secret line, ${secret.name}`) : /Nobody found the secret line/)
  assert.doesNotMatch(text, new RegExp(`% took ${secret.name}`), 'the secret line is never the "popular" line')
  assert.equal(analyzeDay({ day: 1, runs: [], players: [] }).stats.crevassePct, dailyCourse(DATE).jumps.some((j) => j.crevasse) ? 0 : null)
  // The fact only says what happened.
  const none = caption({ ...stats, lines: stats.lines.map((l) => (l.secret ? { ...l, players: 0, pct: 0 } : l)), crevassePct: 0 })
  assert.match(none, /Nobody found the secret line\. Yet\./)
  assert.doesNotMatch(none, /crevasse/)
})

test('packages are published with an index, newest first', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skiddle-'))
  const bucket = folderBucket(dir)
  for (const n of [1, 3, 2]) {
    const day = path.join(dir, 'src' + n)
    fs.mkdirSync(day)
    fs.writeFileSync(path.join(day, 'caption.txt'), 'day ' + n)
    await publishPackage(bucket, day, { day: n, files: { caption: 'caption.txt' } })
  }
  const index = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'))
  assert.deepEqual(index.map((d) => d.day), [3, 2, 1])
  assert.equal(fs.readFileSync(path.join(dir, 'day-2', 'caption.txt'), 'utf8'), 'day 2')
  const listed = await reelIndex({ SKIDDLE_OUT_DIR: dir })
  assert.equal(listed.days.length, 3)
})

test('the daily pipeline refuses to post synthetic players', async () => {
  const { store } = await day(3)
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'skiddle-'))
  const result = await runDaily({ day: 1, store, out, noVideo: true, log: () => {} })
  assert.ok(result.manifest.synthetic)
  assert.ok(fs.existsSync(path.join(result.dir, 'caption.txt')))
  assert.ok(fs.existsSync(path.join(result.dir, 'reel.json')))
  await assert.rejects(
    runDaily({ day: 1, store, out, noVideo: true, instagram: true, log: () => {} }),
    /synthetic/,
  )
})
