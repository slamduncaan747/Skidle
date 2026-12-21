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
  dateKeyForPuzzle,
  puzzleNumber,
  isDateKey,
  LAUNCH_DATE,
} from '../src/daily/Daily.mjs'
import { dailyTrack, tierTracks } from '../src/tracks/Daily.mjs'
// The rotation tests follow the medium tier, the default daily course.
const tracks = tierTracks('medium')
import { PERFECT, randomSkill, skiBot } from '../pipeline/lib/bot.mjs'
import { dailyRandom } from '../src/daily/Daily.mjs'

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
  assert.ok(course.lanes.length > 1, 'a track with a shortcut')
  const live = skiBot(course, randomSkill(dailyRandom(9), 0.4), 9)
  assert.ok(live.done)
  const replay = replayRun(course, encodeInputs(live.input))
  assert.deepEqual(summarizeRun(replay), summarizeRun(live))
  assert.equal(replay.player.x, live.player.x)
})

test('verification accepts honest claims and flags forged ones', () => {
  const course = dailyCourse('2026-12-20')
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
  // Same inputs on the next day's track, or on this track mirrored one lap
  // of the rotation later, do not produce the claimed result.
  const mirrored = dateKeyForPuzzle(tracks.length + 1)
  assert.equal(dailyCourse(mirrored).def.id, course.def.id)
  for (const other of ['2026-12-21', mirrored])
    assert.notEqual(verifyRun(dailyCourse(other), inputs, claim).status, 'verified', other)
  // Bonus gates count: claiming one the replay didn't hit is a mismatch.
  assert.equal(verifyRun(course, inputs, { ...claim, bonus: run.bonus + 1 }).status, 'mismatch')
  assert.equal(verifyRun(course, inputs, { ...claim, bonus: run.bonus }).status, 'verified')
  assert.equal(verifyRun(course, 'C60', claim).status, 'rejected')
  assert.equal(verifyRun(course, inputs + 'A60', claim).status, 'rejected')
  assert.equal(verifyRun(course, 'nonsense', claim).status, 'rejected')
})

test('run milliseconds are exact', () => {
  assert.equal(runMs(1058), 17633)
  assert.equal(runMs(60, 2), 3000)
  assert.equal(runMs(60, 2, 3), 0)
})

test('puzzle numbers and date keys', () => {
  assert.equal(puzzleNumber(LAUNCH_DATE), 1)
  assert.equal(dateKeyForPuzzle(1), LAUNCH_DATE)
  assert.equal(puzzleNumber(dateKeyForPuzzle(400)), 400)
  assert.ok(isDateKey('2027-02-28'))
  assert.ok(!isDateKey('2027-02-30'))
  assert.ok(!isDateKey('tomorrow'))
})

test('date keys give the same course and number as the game', () => {
  // Same local calendar days the game sees, wherever this test runs.
  for (let day = -3; day <= 30; day++) {
    const key = dateKeyForPuzzle(day)
    const [y, m, d] = key.split('-').map(Number)
    const game = dailyTrack(new Date(y, m - 1, d, 23, 59))
    const course = dailyCourse(key)
    assert.equal(course.day, game.daily, key)
    assert.equal(course.day, day, key)
    assert.equal(course.name, game.name, key)
    assert.deepEqual(course.gates, game.gates, key)
  }
  assert.equal(dailyCourse(LAUNCH_DATE).courseId, tracks.find((t) => t.tier === 'medium').id + '@' + LAUNCH_DATE)
  const medium = tracks.filter((t) => t.tier === 'medium')
  const mirror = dailyCourse(dateKeyForPuzzle(medium.length + 1))
  assert.equal(mirror.courseId, medium[0].id + '/mirror@' + mirror.dateKey)
})

test('an ace finishes every daily course both ways, and its run verifies', () => {
  for (let day = 1; day <= tracks.length * 2; day++) {
    const course = dailyCourse(dateKeyForPuzzle(day))
    const run = skiBot(course, PERFECT, day)
    assert.ok(run.done, course.courseId)
    assert.equal(run.penalty, 0, course.courseId)
    assert.ok(run.crashes <= 2, course.courseId + ' crashes ' + run.crashes)
    const claim = { frames: run.frames, penalty: run.penalty, bonus: run.bonus }
    assert.equal(verifyRun(course, encodeInputs(run.input), claim).status, 'verified', course.courseId)
  }
})

test('random bots finish every track and take its shortcuts', () => {
  const rand = dailyRandom(5)
  for (let day = 1; day <= tracks.length; day++) {
    const course = dailyCourse(dateKeyForPuzzle(day))
    const taken = new Set()
    for (let i = 0; i < 12; i++) {
      const run = skiBot(course, randomSkill(rand), i + 1)
      assert.ok(run.done, course.courseId)
      for (const l of run.lanes) taken.add(l)
    }
    if (course.lanes.length > 1) assert.ok(taken.size > 0, course.courseId + ' shortcuts')
  }
})

test('simulation fingerprint is stable', () => {
  assert.match(simFingerprint(), /^[0-9a-f]{8}$/)
  assert.equal(simFingerprint(), simFingerprint())
})
