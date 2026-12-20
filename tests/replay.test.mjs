import test from 'node:test'
import assert from 'node:assert/strict'
import {
  decodeInputs,
  encodeInputs,
  inputCursor,
  inputMask,
  maskKeys,
} from '../src/race/Inputs.mjs'
import {
  replayRun,
  runMs,
  simFingerprint,
  summarizeRun,
  verifyRun,
} from '../src/race/Replay.mjs'
import {
  dailyCourse,
  dailyLayout,
  dateKeyForDay,
  dayNumber,
  isDateKey,
  LAUNCH_DATE,
} from '../src/daily/Daily.mjs'
import { PERFECT, randomSkill, skiBot } from '../pipeline/lib/bot.mjs'
import { seededRandom } from '../src/daily/Daily.mjs'

test('input masks and run-length encoding round trip', () => {
  const keys = { left: true, right: false, tuck: true, brake: false, hop: true }
  assert.deepEqual(maskKeys(inputMask(keys)), keys)
  const pairs = [
    [0, 3],
    [31, 1],
    [5, 120],
  ]
  assert.equal(encodeInputs(pairs), 'A3f1F120')
  assert.deepEqual(decodeInputs('A3f1F120'), pairs)
  const cursor = inputCursor('B2A1')
  assert.equal(cursor.next().left, true)
  assert.equal(cursor.next().left, true)
  assert.equal(cursor.next().left, false)
  assert.equal(cursor.next(), null)
  assert.throws(() => decodeInputs('A3;drop table'))
})

test('a recorded run replays to the identical result', () => {
  const course = dailyCourse('2026-12-21')
  const live = skiBot(course, randomSkill(seededRandom(9), 0.4), 9)
  assert.ok(live.done)
  const replay = replayRun(course, encodeInputs(live.input))
  assert.deepEqual(summarizeRun(replay), summarizeRun(live))
  assert.equal(replay.player.x, live.player.x)
})

test('verification accepts honest claims and flags forged ones', () => {
  const course = dailyCourse('2026-12-21')
  const run = skiBot(course, PERFECT, 1)
  const inputs = encodeInputs(run.input)
  const claim = { frames: run.frames, penalty: run.penalty }
  assert.equal(verifyRun(course, inputs, claim).status, 'verified')
  assert.equal(
    verifyRun(course, inputs, { ...claim, frames: claim.frames - 2 }).status,
    'drift',
  )
  assert.equal(
    verifyRun(course, inputs, { ...claim, frames: claim.frames - 600 }).status,
    'mismatch',
  )
  // Same inputs on another day's course do not produce the claimed result.
  assert.notEqual(
    verifyRun(dailyCourse('2026-12-22'), inputs, claim).status,
    'verified',
  )
  assert.equal(verifyRun(course, 'C60', claim).status, 'rejected')
  assert.equal(verifyRun(course, inputs + 'A60', claim).status, 'rejected')
  assert.equal(verifyRun(course, 'nonsense', claim).status, 'rejected')
})

test('run milliseconds are exact', () => {
  assert.equal(runMs(1058), 17633)
  assert.equal(runMs(60, 2), 3000)
})

test('day numbers and date keys', () => {
  assert.equal(dayNumber(LAUNCH_DATE), 1)
  assert.equal(dateKeyForDay(1), LAUNCH_DATE)
  assert.equal(dayNumber(dateKeyForDay(400)), 400)
  assert.ok(isDateKey('2027-02-28'))
  assert.ok(!isDateKey('2027-02-30'))
  assert.ok(!isDateKey('tomorrow'))
})

test('daily layouts are stable, vary by date and stay in their zones', () => {
  assert.deepEqual(dailyLayout('2027-03-01'), dailyLayout('2027-03-01'))
  assert.notDeepEqual(dailyLayout('2027-03-01'), dailyLayout('2027-03-02'))
  for (let day = 1; day <= 120; day++) {
    const { gates, trees } = dailyLayout(dateKeyForDay(day))
    assert.equal(gates.length, 8)
    for (const g of gates) {
      assert.ok(-g.z > 140 && -g.z < 400)
      assert.ok(g.side === 'LEFT' ? g.x < -2 : g.x > 2)
    }
    for (const t of trees) assert.ok(-t.z > 768 && -t.z < 932 && t.x < -3.5)
  }
  const sprint = dailyCourse('2027-03-01', true)
  assert.equal(sprint.trees.length, 0)
  assert.equal(sprint.mode, 'sprint')
})

test('every daily layout can be skied clean', () => {
  for (let day = 1; day <= 60; day++) {
    const run = skiBot(dailyCourse(dateKeyForDay(day)), PERFECT, day)
    assert.ok(run.done, 'day ' + day)
    assert.equal(run.penalty, 0, 'day ' + day)
  }
})

test('simulation fingerprint is stable', () => {
  assert.match(simFingerprint(), /^[0-9a-f]{8}$/)
  assert.equal(simFingerprint(), simFingerprint())
})
