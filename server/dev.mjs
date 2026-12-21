// Local server: the game plus the same /api routes as production.
//   node server/dev.mjs            → http://localhost:8000, runs saved in .data/
// Uses Supabase instead when SUPABASE_URL and SUPABASE_SECRET_KEY are set.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import runs from '../api/runs.mjs'
import leaderboard from '../api/leaderboard.mjs'
import events from '../api/events.mjs'
import reels from '../api/reels.mjs'
import admin from '../api/admin.mjs'

// The admin page's data needs no key on this machine.
process.env.SKIDDLE_LOCAL ??= '1'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const api = {
  '/api/runs': runs,
  '/api/leaderboard': leaderboard,
  '/api/events': events,
  '/api/reels': reels,
  '/api/admin': admin,
}
const types = {
  '.html': 'text/html; charset=utf-8',
  '.mjs': 'text/javascript',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.pt': 'application/octet-stream',
  '.txt': 'text/plain; charset=utf-8',
}

export function serve(port = 8000, dir = root, { quiet = false } = {}) {
  const server = http.createServer((req, res) => {
    const { pathname } = new URL(req.url, 'http://local')
    if (api[pathname]) return api[pathname](req, res)
    const file = path.join(dir, decodeURIComponent(pathname).replace(/\/$/, '/index.html'))
    if (!file.startsWith(dir + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.statusCode = 404
      return res.end('Not found')
    }
    res.setHeader('content-type', types[path.extname(file)] || 'application/octet-stream')
    res.setHeader('cache-control', 'no-store')
    fs.createReadStream(file).pipe(res)
  })
  return new Promise((resolve) =>
    server.listen(port, '127.0.0.1', () => {
      if (!quiet) console.log(`Skiddle on http://localhost:${server.address().port}`)
      resolve(server)
    }),
  )
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  serve(Number(process.env.PORT) || 8000)
