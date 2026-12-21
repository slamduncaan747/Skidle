// Adapts the handlers to Node's (req, res), as used by Vercel functions and
// the dev server. Bodies may arrive parsed (Vercel), as a string
// (sendBeacon's text/plain) or as a raw stream (node:http).
import { HttpError } from './handlers.mjs'
import { storeFromEnv, StoreMissing } from './stores/index.mjs'

let store
async function readBody(req) {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') return JSON.parse(req.body || 'null')
    if (Buffer.isBuffer(req.body)) return JSON.parse(req.body.toString() || 'null')
    return req.body
  }
  let raw = ''
  for await (const chunk of req) {
    raw += chunk
    if (raw.length > 200000) throw new HttpError(413, 'Body too large')
  }
  return JSON.parse(raw || 'null')
}

function send(res, status, data, cache) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('access-control-allow-origin', process.env.ALLOWED_ORIGIN || '*')
  res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS')
  res.setHeader('access-control-allow-headers', 'content-type, x-admin-key')
  res.setHeader('cache-control', cache || 'no-store')
  res.end(data === undefined ? '' : JSON.stringify(data))
}

// needsStore: false for endpoints that never touch the database (they then
// work before the Supabase secret key is configured). before(ctx) runs ahead
// of opening the database, for checks such as the admin key.
export function route(method, handler, { cache, needsStore = true, before } = {}) {
  return async (req, res) => {
    if (req.method === 'OPTIONS') return send(res, 204)
    if (req.method !== method) return send(res, 405, { error: 'Use ' + method })
    try {
      const ctx = {
        country: req.headers['x-vercel-ip-country'] || null,
        now: Date.now(),
        headers: req.headers,
      }
      await before?.(ctx)
      if (needsStore) store ??= storeFromEnv()
      const url = new URL(req.url, 'http://local')
      const input =
        method === 'GET' ? Object.fromEntries(url.searchParams) : await readBody(req)
      const result = await handler(store, input, ctx)
      send(res, 200, result, typeof cache === 'function' ? cache(input) : cache)
    } catch (err) {
      if (err instanceof HttpError) return send(res, err.status, { error: err.message })
      if (err instanceof StoreMissing) return send(res, 503, { error: err.message })
      if (err instanceof SyntaxError) return send(res, 400, { error: 'Invalid JSON' })
      console.error(err)
      send(res, 500, { error: 'Server error' })
    }
  }
}
