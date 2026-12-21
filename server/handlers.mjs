// Request handlers shared by the Vercel functions (api/) and the local dev
// server. They take a store (see server/stores) and plain JSON, so they run
// the same against Supabase or a local folder.
import {
  dailyCourse,
  DAILY_TIERS,
  dateKeyForPuzzle,
  puzzleNumber,
  isDateKey,
} from '../src/daily/Daily.mjs'
import { playerAlias } from '../src/daily/Alias.mjs'
import { simFingerprint, verifyRun } from '../src/race/Replay.mjs'

export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const COUNTED = ['verified', 'drift']
const EVENT_KINDS = new Set(['session', 'start', 'abandon', 'share', 'view'])
const HOUR = 3600000

const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : null)
const int = (value) => (Number.isInteger(value) ? value : null)
const utcDateKey = (ms) => new Date(ms).toISOString().slice(0, 10)

// Building a track takes a few milliseconds; warm functions reuse it.
const courses = new Map()
function courseFor(dateKey, tier) {
  const k = dateKey + '#' + tier
  if (!courses.has(k)) {
    if (courses.size > 24) courses.clear()
    courses.set(k, dailyCourse(dateKey, tier))
  }
  return courses.get(k)
}
// Runs from before the three-tier days said 'daily'; they raced one track.
const tierOf = (mode) => (mode === 'daily' ? 'medium' : mode)

// Local calendar dates run from UTC-12 to UTC+14. Allow two extra days behind
// so runs queued offline still land on their own day.
export function acceptsDate(dateKey, now = Date.now()) {
  return (
    isDateKey(dateKey) &&
    dateKey >= utcDateKey(now - 60 * HOUR) &&
    dateKey <= utcDateKey(now + 14 * HOUR)
  )
}

export async function submitRun(store, body, ctx = {}) {
  const now = ctx.now ?? Date.now()
  if (!body || typeof body !== 'object') throw new HttpError(400, 'Expected a JSON body')
  const { playerId, dateKey, inputs, claim } = body
  const mode = tierOf(body.mode)
  if (!UUID.test(playerId || '')) throw new HttpError(400, 'Bad playerId')
  // Only the day's three tracks are ranked, one board per tier.
  if (!DAILY_TIERS.includes(mode)) throw new HttpError(400, 'Bad mode')
  if (!acceptsDate(dateKey, now)) throw new HttpError(400, 'Date is not open for runs')
  if (typeof inputs !== 'string' || inputs.length > 60000)
    throw new HttpError(400, 'Bad inputs')
  if (!claim || !Number.isInteger(claim.frames) || !Number.isInteger(claim.penalty))
    throw new HttpError(400, 'Bad claim')
  if (claim.bonus != null && !Number.isInteger(claim.bonus)) throw new HttpError(400, 'Bad claim')
  const course = courseFor(dateKey, mode)
  if (body.course && body.course !== course.courseId) throw new HttpError(400, 'Wrong course')

  const check = verifyRun(course, inputs, claim)
  if (check.status === 'rejected') throw new HttpError(422, 'Run rejected: ' + check.reason)
  const fingerprint = text(body.fingerprint, 16)
  let status = check.status
  if (status !== 'verified' && fingerprint && fingerprint !== simFingerprint())
    status = 'stale'

  const origin = body.origin || {},
    client = body.client || {}
  const alias = playerAlias(playerId)
  await store.upsertPlayer({
    id: playerId,
    alias,
    day: course.day,
    source: text(origin.source, 60),
    medium: text(origin.medium, 60),
    campaign: text(origin.campaign, 60),
    referrer: text(origin.referrer, 120),
    device: text(client.device, 16),
    country: text(ctx.country, 2),
    tz: text(client.tz, 40),
  })
  const r = check.result
  await store.insertRun({
    player_id: playerId,
    day: course.day,
    date_key: dateKey,
    mode,
    course: course.courseId,
    attempt: int(body.attempt),
    status,
    frames: r.frames,
    penalty: r.penalty,
    bonus: r.bonus,
    total_ms: r.totalMs,
    passed: r.passed,
    gate_log: r.gateLog.map((clean) => (clean ? '1' : '0')).join(''),
    pumps: r.pumps,
    grazes: r.grazes,
    peak_mph: r.peakMph,
    lanes: r.lanes,
    splits_ms: r.splitsMs,
    claim: { frames: claim.frames, penalty: claim.penalty, bonus: claim.bonus ?? null },
    inputs,
    fingerprint,
    device: text(client.device, 16),
    country: text(ctx.country, 2),
    client: {
      ua: text(client.ua, 200),
      w: int(client.w),
      h: int(client.h),
      tz: text(client.tz, 40),
    },
  })
  const response = { status, alias, day: course.day, mode, totalMs: r.totalMs }
  if (!COUNTED.includes(status)) return response
  const standing = await store.standing(course.day, mode, playerId)
  return { ...response, ...standing }
}

export async function leaderboard(store, query = {}, ctx = {}) {
  const now = ctx.now ?? Date.now()
  const day = query.day ? Number(query.day) : puzzleNumber(utcDateKey(now))
  if (!Number.isInteger(day)) throw new HttpError(400, 'Bad day')
  const mode = tierOf(query.mode || query.tier || 'medium')
  if (!DAILY_TIERS.includes(mode)) throw new HttpError(400, 'Bad tier')
  const limit = Math.max(1, Math.min(100, Number(query.limit) || 10))
  const top = await store.leaderboard(day, mode, limit)
  const result = {
    day,
    dateKey: dateKeyForPuzzle(day),
    mode,
    top: top.map((row, i) => ({
      rank: i + 1,
      alias: playerAlias(row.player_id),
      totalMs: row.total_ms,
      penalty: row.penalty,
    })),
  }
  if (query.player && UUID.test(query.player))
    result.you = await store.standing(day, mode, query.player)
  return result
}

export async function logEvents(store, body) {
  if (!body || !UUID.test(body.playerId || '') || !Array.isArray(body.events))
    throw new HttpError(400, 'Bad events')
  const rows = []
  for (const e of body.events.slice(0, 50)) {
    if (!e || !EVENT_KINDS.has(e.kind)) continue
    const { kind, dateKey, at, ...data } = e
    const json = JSON.stringify(data)
    rows.push({
      player_id: body.playerId,
      day: isDateKey(dateKey) ? puzzleNumber(dateKey) : null,
      kind,
      data: json.length > 2000 ? {} : data,
    })
  }
  if (rows.length) await store.insertEvents(rows)
  return { stored: rows.length }
}
