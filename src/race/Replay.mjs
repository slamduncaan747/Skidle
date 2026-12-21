import { Run } from './Run.mjs'
import { decodeInputs, inputCursor, inputTicks } from './Inputs.mjs'
import { dailyCourse, hashText, LAUNCH_DATE } from '../daily/Daily.mjs'
import { tracks } from '../tracks/Tracks.mjs'

export const MAX_RUN_TICKS = 60 * 600

// Integer milliseconds so totals compare exactly: frames are 1/60 s,
// penalties add whole seconds and bonus gates take whole seconds off.
export function runMs(frames, penalty = 0, bonus = 0) {
  return Math.round((frames * 50) / 3) + (penalty - bonus) * 1000
}

// Re-simulate a run from its inputs. onTick sees the run after each tick.
export function replayRun(course, inputs, onTick) {
  const run = new Run(course)
  const cursor = inputCursor(inputs)
  let keys
  while (!run.done && (keys = cursor.next())) {
    const events = run.advance(keys)
    if (onTick) onTick(run, events)
  }
  return run
}

export function summarizeRun(run) {
  return {
    frames: run.frames,
    penalty: run.penalty,
    bonus: run.bonus || 0,
    totalMs: runMs(run.frames, run.penalty, run.bonus || 0),
    passed: run.passed,
    gateLog: run.gateLog.slice(),
    pumps: run.pumps,
    // Tree and rock hits (stored as grazes), and new contacts with the side wall.
    grazes: run.crashes,
    scrapes: run.scrapes,
    peakMph: Math.round(run.peak),
    lanes: [...(run.lanes || [])],
    splitsMs: run.splits.map((s) => Math.round(s * 1000)),
  }
}

// Replays a submission and compares it with what the client reported.
//   verified  identical frame count, penalties and bonuses
//   drift     penalties match, finish within 3 ticks (floating-point
//             differences between JS engines); the replayed time is canonical
//   mismatch  anything else; kept for analysis, excluded from leaderboards
//   rejected  malformed, too long, or never reaches the finish
export function verifyRun(course, inputs, claim = {}) {
  let pairs
  try {
    pairs = decodeInputs(inputs)
  } catch {
    return { status: 'rejected', reason: 'malformed inputs' }
  }
  const ticks = inputTicks(pairs)
  if (!ticks) return { status: 'rejected', reason: 'empty inputs' }
  if (ticks > MAX_RUN_TICKS) return { status: 'rejected', reason: 'too long' }
  const run = replayRun(course, pairs)
  if (!run.done) return { status: 'rejected', reason: 'did not finish' }
  if (run.frames !== ticks)
    return { status: 'rejected', reason: 'inputs continue past finish' }
  const result = summarizeRun(run)
  let status = 'mismatch'
  // Older clients do not send bonus; their claim is checked without it.
  const scored =
    claim.penalty === result.penalty && (claim.bonus == null || claim.bonus === result.bonus)
  if (scored && claim.frames === result.frames) status = 'verified'
  else if (scored && Math.abs(claim.frames - result.frames) <= 3) status = 'drift'
  return { status, result }
}

let fingerprint
// A short hash of the simulation and track code. It changes whenever physics,
// terrain or a track's layout change, so the server can tell a
// stale cached client from a cheat, and the video pipeline can refuse to
// replay runs recorded with different rules. Values are rounded to 10
// significant digits so last-bit differences between engines do not count.
export function simFingerprint() {
  if (fingerprint) return fingerprint
  // Physics on the launch-day course plus the data of every track in the
  // rotation, so the hash only moves when code or tracks change, never
  // because the date did.
  const run = new Run(dailyCourse(LAUNCH_DATE))
  for (let i = 0; i < 6000 && !run.done; i++) {
    const phase = Math.floor(i / 37) % 6
    run.advance({
      left: phase === 1 || phase === 4,
      right: phase === 2 || phase === 5,
      tuck: phase === 0 || phase === 3,
      brake: i % 500 === 250,
      hop: i % 700 === 350,
    })
  }
  const p = run.player
  const state = [run.frames, run.penalty, run.passed, run.pumps, run.crashes, run.scrapes]
    .concat([p.x, p.y, p.z, p.speed, p.heading].map((v) => v.toPrecision(10)))
    .concat(JSON.stringify(tracks))
    .join('|')
  return (fingerprint = hashText(state).toString(16).padStart(8, '0'))
}
