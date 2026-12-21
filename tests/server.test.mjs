import test from 'node:test'
import assert from 'node:assert/strict'
import {
  acceptsDate,
  HttpError,
  leaderboard,
  logEvents,
  submitRun,
} from '../server/handlers.mjs'
import { bestPerPlayer, fileStore } from '../server/stores/file.mjs'
import { supabaseAuth, supabaseStore } from '../server/stores/supabase.mjs'
import { dailyCourse } from '../src/daily/Daily.mjs'
import { encodeInputs } from '../src/race/Inputs.mjs'
import { simFingerprint } from '../src/race/Replay.mjs'
import { PERFECT, randomSkill, skiBot } from '../pipeline/lib/bot.mjs'
import { dailyRandom } from '../src/daily/Daily.mjs'

const DATE = '2026-12-20'
const NOW = Date.parse('2026-12-20T15:00:00Z')
const id = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0')

function submission(playerId, run, extra = {}) {
  const course = dailyCourse(DATE)
  return {
    playerId,
    dateKey: DATE,
    day: course.day,
    mode: 'daily',
    course: course.courseId,
    fingerprint: simFingerprint(),
    attempt: 1,
    claim: { frames: run.frames, penalty: run.penalty },
    inputs: encodeInputs(run.input),
    client: { device: 'touch', tz: 'Europe/Oslo' },
    origin: { source: 'instagram' },
    ...extra,
  }
}

test('submitted runs are verified, stored and ranked', async () => {
  const store = fileStore()
  const course = dailyCourse(DATE)
  const fast = skiBot(course, PERFECT, 1)
  const slow = skiBot(course, randomSkill(dailyRandom(3), 0.1), 3)
  assert.ok(slow.total > fast.total)
  const a = await submitRun(store, submission(id(1), slow), { now: NOW, country: 'NO' })
  assert.equal(a.status, 'verified')
  assert.deepEqual([a.rank, a.players], [1, 1])
  const b = await submitRun(store, submission(id(2), fast), { now: NOW })
  assert.deepEqual([b.rank, b.players], [1, 2])
  // A player's slower retry does not change their best.
  const again = await submitRun(store, submission(id(2), slow), { now: NOW })
  assert.deepEqual([again.rank, again.bestMs], [1, b.totalMs])
  const board = await leaderboard(store, { day: '1', player: id(1) }, { now: NOW })
  assert.deepEqual(board.top.map((r) => r.totalMs), [b.totalMs, a.totalMs])
  assert.equal(board.you.rank, 2)
  const [player] = await store.playersByIds([id(1)])
  assert.equal(player.source, 'instagram')
  assert.equal(player.country, 'NO')
})

test('each tier has its own board, and a run must match its tier', async () => {
  const store = fileStore()
  const hard = dailyCourse(DATE, 'hard')
  const run = skiBot(hard, PERFECT, 1)
  const entry = { ...submission(id(1), run), mode: 'hard', course: hard.courseId }
  assert.equal((await submitRun(store, entry, { now: NOW })).status, 'verified')
  const boards = {}
  for (const tier of ['easy', 'medium', 'hard'])
    boards[tier] = (await leaderboard(store, { day: '1', tier }, { now: NOW })).top.length
  assert.deepEqual(boards, { easy: 0, medium: 0, hard: 1 })
  // The hard run sent as a medium run names the wrong course.
  await assert.rejects(submitRun(store, { ...entry, mode: 'medium' }, { now: NOW }), /Wrong course/)
  await assert.rejects(submitRun(store, { ...entry, mode: 'sprint' }, { now: NOW }), /Bad mode/)
})

test('forged and malformed runs do not reach the leaderboard', async () => {
  const store = fileStore()
  const run = skiBot(dailyCourse(DATE), PERFECT, 1)
  const forged = submission(id(1), run, { claim: { frames: run.frames - 300, penalty: 0 } })
  assert.equal((await submitRun(store, forged, { now: NOW })).status, 'mismatch')
  assert.equal((await store.leaderboard(1, 'medium', 10)).length, 0)
  const bad = [
    { ...submission(id(1), run), playerId: 'me' },
    { ...submission(id(1), run), dateKey: '2027-06-01' },
    { ...submission(id(1), run), inputs: 'B9999' },
    { ...submission(id(1), run), course: 'elsewhere' },
    { ...submission(id(1), run), mode: 'sprint' },
    null,
  ]
  for (const body of bad)
    await assert.rejects(submitRun(store, body, { now: NOW }), HttpError)
})

test('run dates follow every timezone on earth', () => {
  const at = Date.parse('2026-12-21T15:00:00Z')
  assert.ok(acceptsDate('2026-12-21', at))
  assert.ok(acceptsDate('2026-12-22', Date.parse('2026-12-21T11:00:00Z')))
  assert.ok(acceptsDate('2026-12-19', at))
  assert.ok(!acceptsDate('2026-12-17', at))
  assert.ok(!acceptsDate('2026-12-23', at))
})

test('events are filtered to known kinds', async () => {
  const store = fileStore()
  const res = await logEvents(store, {
    playerId: id(1),
    events: [
      { kind: 'start', dateKey: DATE, attempt: 2 },
      { kind: 'drop table' },
      { kind: 'abandon', dateKey: 'never', distance: 300 },
    ],
  })
  assert.equal(res.stored, 2)
})

test('best per player keeps the fastest counted run', () => {
  const rows = [
    { id: 1, player_id: 'a', status: 'verified', total_ms: 50000 },
    { id: 2, player_id: 'a', status: 'drift', total_ms: 45000 },
    { id: 3, player_id: 'a', status: 'mismatch', total_ms: 1000 },
    { id: 4, player_id: 'b', status: 'verified', total_ms: 45000 },
  ]
  assert.deepEqual(bestPerPlayer(rows).map((r) => r.id), [2, 4])
})

test('the Supabase store speaks PostgREST', async () => {
  const calls = []
  const fakeFetch = async (url, init) => {
    calls.push({ url, ...init })
    const body = url.includes('player_standing')
      ? [{ rank: 3, players: 10, best_ms: 41000 }]
      : url.includes('/runs?')
        ? Array.from({ length: calls.length === 1 ? 1000 : 5 }, (_, i) => ({ id: i }))
        : []
    return new Response(JSON.stringify(body), { status: 200 })
  }
  const store = supabaseStore({ url: 'https://x.supabase.co/', key: 'sb_secret_k', fetch: fakeFetch })
  const runs = await store.runsForDay(4)
  assert.equal(runs.length, 1005)
  assert.equal(calls[1].headers.range, '1000-1999')
  assert.equal(calls[0].headers.apikey, 'sb_secret_k')
  assert.equal(calls[0].headers.authorization, undefined)
  assert.match(calls[0].url, /\/rest\/v1\/runs\?select=\*&day=eq\.4&mode=eq\.medium/)
  calls.length = 0
  assert.deepEqual(await store.standing(4, 'daily', id(1)), { rank: 3, players: 10, bestMs: 41000 })
  assert.equal(JSON.parse(calls[0].body).p_player, id(1))
})

test('a legacy service_role key also goes on the Bearer header', () => {
  assert.deepEqual(supabaseAuth('sb_secret_k'), { apikey: 'sb_secret_k' })
  assert.deepEqual(supabaseAuth('eyJ.x.y'), { apikey: 'eyJ.x.y', authorization: 'Bearer eyJ.x.y' })
})

test('the admin route checks the key before the database, and says when there is none', async () => {
  // A fresh copy of the wrapper, so no database is cached from other tests.
  const { route } = await import('../server/http.mjs?admin-route')
  const { admin, checkAdmin } = await import('../server/admin.mjs')
  const handler = route('GET', (store, q, ctx) => admin(store, q, ctx), { before: (ctx) => checkAdmin(ctx) })
  const call = async (headers = {}) => {
    const res = { headers: {}, setHeader(k, v) { this.headers[k] = v }, end(body) { this.body = JSON.parse(body) } }
    await handler({ method: 'GET', url: '/api/admin?op=ping', headers }, res)
    return res
  }
  const saved = { ...process.env }
  try {
    for (const k of ['ADMIN_TOKEN', 'SKIDDLE_LOCAL', 'SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY']) delete process.env[k]
    process.env.VERCEL = '1'
    let res = await call()
    assert.equal(res.statusCode, 503)
    assert.match(res.body.error, /ADMIN_TOKEN/)
    process.env.ADMIN_TOKEN = 'secret'
    res = await call({ 'x-admin-key': 'guess' })
    assert.equal(res.statusCode, 401)
    res = await call({ 'x-admin-key': 'secret' })
    assert.equal(res.statusCode, 503)
    assert.match(res.body.error, /SUPABASE_SECRET_KEY/)
  } finally {
    for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k]
    Object.assign(process.env, saved)
  }
})

test('admin data needs the admin key, except on the local dev server', async () => {
  const { admin } = await import('../server/admin.mjs')
  const { simulateDay } = await import('../pipeline/lib/rehearsal.mjs')
  const store = fileStore()
  const result = await simulateDay(store, { date: '2026-12-21', players: 4 })
  const ask = (query, env, key) => admin(store, query, { headers: key ? { 'x-admin-key': key } : {} }, env)
  await assert.rejects(ask({ op: 'ping' }, {}), /ADMIN_TOKEN/)
  await assert.rejects(ask({ op: 'ping' }, { ADMIN_TOKEN: 'secret' }), /admin key/)
  await assert.rejects(ask({ op: 'ping' }, { ADMIN_TOKEN: 'secret' }, 'guess'), /admin key/)
  assert.equal((await ask({ op: 'ping' }, { ADMIN_TOKEN: 'secret' }, 'secret')).ok, true)
  assert.equal((await ask({ op: 'ping' }, { SKIDDLE_LOCAL: '1' })).ok, true)
  const day = await ask({ op: 'day', day: String(result.day) }, { SKIDDLE_LOCAL: '1' })
  assert.equal(day.totalRuns, result.runs)
  assert.equal(day.runs.length, result.runs)
  assert.equal(day.players.length, 4)
  assert.equal(day.next, null)
  assert.ok(day.runs.every((r) => typeof r.inputs === 'string' && r.status === 'verified'))
  const overview = await ask({ op: 'overview' }, { SKIDDLE_LOCAL: '1' })
  assert.equal(overview.summary[0].players, 4)
  assert.equal(overview.acquisition.reduce((n, a) => n + a.new_players, 0), 4)
})
