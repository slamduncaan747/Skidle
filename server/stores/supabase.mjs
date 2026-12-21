// Supabase (PostgREST) store over plain fetch, so the API has no dependencies.
// Needs the project URL and a secret / service-role key, which bypasses row
// level security. Keep that key server-side only. Schema: supabase/migrations.
export function supabaseStore({ url, key, fetch: doFetch = globalThis.fetch }) {
  if (!url || !key) throw new Error('Supabase store needs url and key')
  const base = url.replace(/\/+$/, '') + '/rest/v1'
  const headers = { ...supabaseAuth(key), 'content-type': 'application/json' }
  async function call(method, route, body, extra = {}) {
    const res = await doFetch(base + route, {
      method,
      headers: { ...headers, ...extra },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    if (!res.ok)
      throw new Error(`Supabase ${method} ${route.split('?')[0]} ${res.status}: ${await res.text()}`)
    const payload = await res.text()
    return payload ? JSON.parse(payload) : null
  }
  const q = encodeURIComponent
  // PostgREST caps responses at the project's max rows (1000 by default).
  async function all(route) {
    const out = []
    for (let from = 0; ; from += 1000) {
      const page = await call('GET', route, undefined, {
        range: `${from}-${from + 999}`,
        'range-unit': 'items',
      })
      out.push(...page)
      if (page.length < 1000) return out
    }
  }
  return {
    kind: 'supabase',
    async upsertPlayer(p) {
      await call('POST', '/rpc/touch_player', { p })
    },
    async insertRun(row) {
      await call('POST', '/runs', row, { prefer: 'return=minimal' })
    },
    async standing(day, mode, playerId) {
      const [row] = await call('POST', '/rpc/player_standing', {
        p_day: day,
        p_mode: mode,
        p_player: playerId,
      })
      return row
        ? { rank: row.rank, players: row.players, bestMs: row.best_ms }
        : { rank: null, players: 0, bestMs: null }
    },
    async leaderboard(day, mode, limit) {
      return call(
        'GET',
        `/daily_best?select=player_id,total_ms,frames,penalty,passed,created_at` +
          `&day=eq.${q(day)}&mode=eq.${q(mode)}&order=total_ms.asc,id.asc&limit=${q(limit)}`,
      )
    },
    async runsForDay(day, mode = 'medium') {
      return all(`/runs?select=*&day=eq.${q(day)}&mode=eq.${q(mode)}&order=id.asc`)
    },
    async playersByIds(ids) {
      const out = []
      for (let i = 0; i < ids.length; i += 200)
        out.push(...(await call('GET', `/players?select=*&id=in.(${ids.slice(i, i + 200).join(',')})`)))
      return out
    },
    async insertEvents(rows) {
      await call('POST', '/events', rows, { prefer: 'return=minimal' })
    },
    // The analytics views (supabase/migrations), newest first.
    async overview() {
      const [summary, funnel, retention, acquisition] = await Promise.all([
        call('GET', '/daily_summary?select=*&order=day.desc&limit=90'),
        call('GET', '/daily_funnel?select=*&order=day.desc&limit=90'),
        call('GET', '/retention?select=*&order=cohort_day.desc&limit=90'),
        call('GET', '/acquisition?select=*&order=day.desc,new_players.desc&limit=500'),
      ])
      return { summary, funnel, retention, acquisition }
    },
  }
}

// New secret keys (sb_secret_...) are not JWTs: Supabase wants them on the
// apikey header alone and rejects them as a Bearer token. Legacy service_role
// keys are JWTs and go on both headers.
export function supabaseAuth(key) {
  return key.startsWith('sb_') ? { apikey: key } : { apikey: key, authorization: 'Bearer ' + key }
}
