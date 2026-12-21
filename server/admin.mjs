// Data for admin.html: a day's runs (to build its video in the browser) and
// the analytics views. Player data, so it needs the admin key: ADMIN_TOKEN on
// Vercel, sent by the admin page as the x-admin-key header. The local dev
// server (npm run dev) answers without a key.
import crypto from 'node:crypto'
import { HttpError, COUNTED } from './handlers.mjs'
import { dateKeyForPuzzle } from '../src/daily/Daily.mjs'

const PAGE = 2500 // runs per response; Vercel caps a response at 4.5 MB

function sameKey(a, b) {
  const hash = (v) => crypto.createHash('sha256').update(String(v)).digest()
  return crypto.timingSafeEqual(hash(a), hash(b))
}

export function checkAdmin(ctx = {}, env = process.env) {
  if (!env.ADMIN_TOKEN) {
    if (env.SKIDDLE_LOCAL === '1') return
    throw new HttpError(503, 'Admin data is off: set ADMIN_TOKEN on Vercel, then enter it on the admin page')
  }
  const key = ctx.headers?.['x-admin-key']
  if (!key || !sameKey(key, env.ADMIN_TOKEN)) throw new HttpError(401, 'Wrong or missing admin key')
}

// GET /api/admin?op=day&day=12[&offset=0]: the day's counted runs with what
// analysis and the reel need, a page at a time, plus their players.
// GET /api/admin?op=overview: daily summary, funnel, retention, acquisition.
// GET /api/admin?op=ping: checks the key.
export async function admin(store, query = {}, ctx = {}, env = process.env) {
  checkAdmin(ctx, env)
  if (query.op === 'ping') return { ok: true, store: store.kind }
  if (query.op === 'overview') return { store: store.kind, ...(await store.overview()) }
  if (query.op === 'day') {
    const day = Number(query.day)
    if (!Number.isInteger(day) || day < 1) throw new HttpError(400, 'Bad day')
    const offset = Math.max(0, Number(query.offset) || 0)
    const all = await store.runsForDay(day, 'medium')
    const counted = all.filter((r) => COUNTED.includes(r.status))
    const page = counted.slice(offset, offset + PAGE).map((r) => ({
      id: r.id,
      player_id: r.player_id,
      status: r.status,
      attempt: r.attempt,
      inputs: r.inputs,
      frames: r.frames,
      penalty: r.penalty,
      bonus: r.bonus ?? 0,
      total_ms: r.total_ms,
      gate_log: r.gate_log,
      pumps: r.pumps,
      grazes: r.grazes,
      peak_mph: r.peak_mph,
      lanes: r.lanes,
      device: r.device,
      fingerprint: r.fingerprint,
    }))
    const ids = [...new Set(page.map((r) => r.player_id))]
    const players = (await store.playersByIds(ids)).map((p) => ({
      id: p.id,
      first_day: p.first_day,
      country: p.country,
      source: p.source,
    }))
    const next = offset + PAGE < counted.length ? offset + PAGE : null
    return { day, dateKey: dateKeyForPuzzle(day), store: store.kind, totalRuns: all.length, runs: page, players, next }
  }
  throw new HttpError(400, 'Unknown op')
}
