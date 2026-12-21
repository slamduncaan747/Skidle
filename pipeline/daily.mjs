// The daily content pipeline. For one puzzle day it:
//   1. loads every run (Supabase, or a local .data folder)
//   2. replays each run to re-verify it and picks every player's best
//   3. writes stats.json and an Instagram caption
//   4. renders the swarm reel (reel.mp4 + cover.jpg) and the line poster
//   5. optionally uploads the package for the studio page, and posts the reel
//
//   node pipeline/daily.mjs                 yesterday (UTC), local .data
//   node pipeline/daily.mjs --day 12        a specific puzzle
//   node pipeline/daily.mjs --upload        also publish to the reels bucket
//   node pipeline/daily.mjs --instagram     also post the reel (needs IG_* env)
// Run at or after 12:00 UTC so the day has ended in every timezone.
import fs from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { dateKeyForPuzzle, puzzleNumber, isDateKey, GAME_NAME } from '../src/daily/Daily.mjs'
import { storeFromEnv } from '../server/stores/index.mjs'
import { fileStore } from '../server/stores/file.mjs'
import { analyzeDay } from './lib/analyze.mjs'
import { caption } from './lib/caption.mjs'
import { folderBucket, publishPackage, supabaseBucket } from './lib/storage.mjs'
import { publishReel } from './lib/instagram.mjs'
import { renderMap, renderReel } from './render.mjs'
// Synthetic players (pipeline/lib/rehearsal.mjs) use the 5e000000- id prefix.
import { SYNTHETIC_ID } from './lib/rehearsal.mjs'


export async function runDaily(opts) {
  const log = opts.log || console.log
  const env = opts.env || process.env
  const day = opts.day ?? puzzleNumber(new Date(Date.now() - 864e5).toISOString().slice(0, 10))
  const dateKey = dateKeyForPuzzle(day)
  const store = opts.store || (opts.data ? fileStore(opts.data) : storeFromEnv(env))
  const dir = path.join(opts.out || 'out', `day-${day}`)
  fs.mkdirSync(dir, { recursive: true })
  log(`${GAME_NAME} #${day} (${dateKey}) from ${store.kind} store → ${dir}`)

  const runs = await store.runsForDay(day, 'medium')
  const players = await store.playersByIds([...new Set(runs.map((r) => r.player_id))])
  const { stats, cast } = analyzeDay({ day, runs, players })
  const synthetic = opts.synthetic || cast.some((c) => SYNTHETIC_ID.test(c.id))
  for (const w of stats.warnings) log('Warning: ' + w)
  log(`${stats.runs} runs, ${stats.players} players${synthetic ? ' (SYNTHETIC)' : ''}`)

  const text = caption(stats, { cta: opts.cta })
  fs.writeFileSync(path.join(dir, 'stats.json'), JSON.stringify(stats, null, 2))
  fs.writeFileSync(path.join(dir, 'caption.txt'), text + '\n')
  const limit = opts.maxSkiers ? cast.slice(0, opts.maxSkiers) : cast
  const config = {
    dateKey,
    day,
    brand: GAME_NAME,
    cast: limit,
    stats,
    fps: 30,
    speed: opts.speed || 1,
    synthetic,
  }
  fs.writeFileSync(path.join(dir, 'reel.json'), JSON.stringify(config))
  const files = { stats: 'stats.json', caption: 'caption.txt' }
  if (!opts.noVideo) {
    await renderMap(config, path.join(dir, 'lines.png'))
    files.lines = 'lines.png'
    await renderReel(config, path.join(dir, 'reel.mp4'), {
      cover: path.join(dir, 'cover.jpg'),
      frames: opts.frames,
      music: opts.music,
      log,
    })
    Object.assign(files, { reel: 'reel.mp4', cover: 'cover.jpg' })
  }
  const manifest = {
    day,
    dateKey,
    synthetic,
    players: stats.players,
    runs: stats.runs,
    podium: stats.leaderboard.slice(0, 3),
    caption: text,
    generatedAt: new Date().toISOString(),
    fingerprint: stats.fingerprint,
    files,
  }
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2))

  if (opts.upload) {
    const key = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY
    const bucket =
      env.SUPABASE_URL && key
        ? supabaseBucket({ url: env.SUPABASE_URL, key })
        : folderBucket(opts.out || 'out')
    manifest.urls = await publishPackage(bucket, dir, manifest)
    log(`Uploaded to ${bucket.kind}: ${manifest.urls.reel || manifest.urls.stats}`)
  }
  if (opts.instagram) {
    if (synthetic) throw new Error('Refusing to post a reel made from synthetic players')
    if (stats.players < (opts.minPlayers || 1)) throw new Error('Too few players to post')
    if (!manifest.urls?.reel?.startsWith('https://'))
      throw new Error('Posting needs --upload to Supabase so Instagram can fetch the video')
    const post = await publishReel({ videoUrl: manifest.urls.reel, coverUrl: manifest.urls.cover, caption: text, env, log })
    manifest.instagram = post
    fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2))
    log(`Posted: ${post.permalink}`)
  }
  return { dir, manifest, stats }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { values } = parseArgs({
    options: {
      day: { type: 'string' },
      date: { type: 'string' },
      data: { type: 'string' },
      out: { type: 'string', default: 'out' },
      frames: { type: 'string' },
      speed: { type: 'string' },
      music: { type: 'string' },
      cta: { type: 'string' },
      'max-skiers': { type: 'string' },
      'no-video': { type: 'boolean' },
      upload: { type: 'boolean' },
      instagram: { type: 'boolean' },
      'min-players': { type: 'string' },
    },
  })
  if (values.date && !isDateKey(values.date)) throw new Error('--date must be YYYY-MM-DD')
  const num = (v) => (v == null ? undefined : Number(v))
  await runDaily({
    day: values.day ? Number(values.day) : values.date ? puzzleNumber(values.date) : undefined,
    data: values.data,
    out: values.out,
    frames: num(values.frames),
    speed: num(values.speed),
    music: values.music,
    cta: values.cta,
    maxSkiers: num(values['max-skiers']),
    noVideo: values['no-video'],
    upload: values.upload,
    instagram: values.instagram,
    minPlayers: num(values['min-players']),
  })
}
