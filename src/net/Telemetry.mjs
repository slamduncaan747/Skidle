import { encodeInputs } from '../race/Inputs.mjs'
import { simFingerprint } from '../race/Replay.mjs'
import { playerAlias } from '../daily/Alias.mjs'
import { localDateKey } from '../daily/Daily.mjs'

// Anonymous play tracking. No accounts and no personal data: a random player
// id in local storage, first-touch attribution (utm_source / ref / referrer
// host) and coarse device info. Finished runs are sent with their inputs so
// the server can verify them and the daily video can replay them.
// Set window.SKIDDLE_API before main.mjs loads to point at another host, or to
// null to turn tracking off. Without http(s) (file://) it is off.
export function createTelemetry() {
  const api =
    window.SKIDDLE_API !== undefined
      ? window.SKIDDLE_API
      : location.protocol.startsWith('http')
        ? '/api'
        : null
  const storage = {
    get(name) {
      try {
        return JSON.parse(localStorage.getItem('skiddle.' + name))
      } catch {
        return null
      }
    },
    set(name, value) {
      try {
        localStorage.setItem('skiddle.' + name, JSON.stringify(value))
      } catch {}
    },
  }
  let playerId = storage.get('player')
  if (!/^[0-9a-f-]{36}$/.test(playerId || '')) {
    // randomUUID needs a secure context; plain-http LAN testing falls back.
    const hex = [...crypto.getRandomValues(new Uint8Array(16))].map((b) =>
      b.toString(16).padStart(2, '0'),
    )
    hex[6] = '4' + hex[6][1]
    hex[8] = ((parseInt(hex[8], 16) & 0x3f) | 0x80).toString(16)
    playerId = crypto.randomUUID
      ? crypto.randomUUID()
      : [0, 4, 6, 8, 10].map((i, k, a) => hex.slice(i, a[k + 1]).join('')).join('-')
    storage.set('player', playerId)
  }
  let origin = storage.get('origin')
  if (!origin) {
    const params = new URLSearchParams(location.search)
    let referrer = ''
    try {
      referrer = document.referrer ? new URL(document.referrer).hostname : ''
    } catch {}
    origin = {
      source: (params.get('utm_source') || params.get('ref') || referrer || 'direct').slice(0, 60),
      medium: (params.get('utm_medium') || '').slice(0, 60),
      campaign: (params.get('utm_campaign') || '').slice(0, 60),
      referrer: referrer.slice(0, 120),
      firstSeen: localDateKey(),
    }
    storage.set('origin', origin)
  }
  const client = {
    device: matchMedia('(pointer: coarse)').matches ? 'touch' : 'keyboard',
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone || '',
    w: innerWidth,
    h: innerHeight,
    ua: navigator.userAgent.slice(0, 200),
  }
  let queue = []
  function post(path, body) {
    return fetch(api + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      keepalive: true,
    }).then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
  }
  function flush() {
    if (!api || !queue.length) return
    const body = JSON.stringify({ playerId, events: queue.splice(0, 50) })
    if (!navigator.sendBeacon?.(api + '/events', body))
      fetch(api + '/events', { method: 'POST', body, keepalive: true }).catch(() => {})
  }
  // Runs that failed to send are retried on the next visit for two days.
  function retryOutbox() {
    const pending = storage.get('outbox') || []
    storage.set('outbox', [])
    for (const item of pending)
      if (Date.now() - item.sentAt < 2 * 864e5) send(item)
  }
  function send(payload) {
    return post('/runs', payload).catch((err) => {
      // 4xx means the server read and refused it: do not retry.
      if (!(err >= 400 && err < 500)) {
        const pending = storage.get('outbox') || []
        storage.set('outbox', pending.concat(payload).slice(-10))
      }
      return null
    })
  }
  addEventListener('pagehide', flush)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flush()
  })
  if (api) setTimeout(retryOutbox, 3000)
  return {
    playerId,
    alias: playerAlias(playerId),
    enabled: !!api,
    track(kind, data = {}) {
      if (!api) return
      queue.push({ kind, at: Date.now(), dateKey: localDateKey(), ...data })
      if (queue.length >= 20) flush()
    },
    session() {
      this.track('session', { origin, client })
    },
    // Resolves to { status, rank, players, bestMs } or null when offline.
    submit(course, run, attempt) {
      if (!api) return Promise.resolve(null)
      return send({
        v: 1,
        playerId,
        dateKey: course.dateKey,
        day: course.day,
        mode: course.mode,
        course: course.courseId,
        fingerprint: simFingerprint(),
        attempt,
        claim: {
          frames: run.frames,
          penalty: run.penalty,
          bonus: run.bonus,
          passed: run.passed,
          pumps: run.pumps,
        },
        inputs: encodeInputs(run.input),
        client,
        origin,
        sentAt: Date.now(),
      })
    },
  }
}
