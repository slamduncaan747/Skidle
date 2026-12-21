// The list of finished daily packages for the studio page: index.json from
// the public reels bucket, or out/index.json when running locally.
import fs from 'node:fs'
import path from 'node:path'

export async function reelIndex(env = process.env) {
  if (env.SUPABASE_URL) {
    const url = env.SUPABASE_URL.replace(/\/+$/, '') + '/storage/v1/object/public/reels/index.json'
    const res = await fetch(url, { cache: 'no-store' })
    return { days: res.ok ? await res.json() : [] }
  }
  const file = path.join(env.SKIDDLE_OUT_DIR || 'out', 'index.json')
  return { days: fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [] }
}
