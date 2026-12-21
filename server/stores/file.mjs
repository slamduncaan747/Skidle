// The memory store, saved to a folder as JSON files when given one. For local
// development, tests and offline pipeline runs. Not for production.
import fs from 'node:fs'
import path from 'node:path'
import { bestPerPlayer, memoryStore } from './memory.mjs'

export { bestPerPlayer }

export function fileStore(dir) {
  if (!dir) return memoryStore({ kind: 'file' })
  const files = {
    players: path.join(dir, 'players.json'),
    runs: path.join(dir, 'runs.jsonl'),
    events: path.join(dir, 'events.jsonl'),
  }
  const read = (file) =>
    fs.existsSync(file)
      ? fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
      : []
  const append = (file, rows) => fs.appendFileSync(file, rows.map((r) => JSON.stringify(r) + '\n').join(''))
  fs.mkdirSync(dir, { recursive: true })
  return memoryStore({
    kind: 'file',
    players: fs.existsSync(files.players)
      ? Object.values(JSON.parse(fs.readFileSync(files.players, 'utf8')))
      : [],
    runs: read(files.runs),
    events: read(files.events),
    persist: {
      players: (players) => fs.writeFileSync(files.players, JSON.stringify(Object.fromEntries(players))),
      run: (row) => append(files.runs, [row]),
      events: (rows) => append(files.events, rows),
    },
  })
}
