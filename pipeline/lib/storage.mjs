// Where finished packages go. Supabase Storage (public "reels" bucket, made
// by the migration) in production; a local folder otherwise. Both keep an
// index.json that the studio page lists.
import fs from 'node:fs'
import path from 'node:path'
import { supabaseAuth } from '../../server/stores/supabase.mjs'

export function supabaseBucket({ url, key, bucket = 'reels' }) {
  const base = url.replace(/\/+$/, '') + '/storage/v1/object'
  const auth = supabaseAuth(key)
  return {
    kind: 'supabase',
    publicUrl: (file) => `${base}/public/${bucket}/${file}`,
    async put(file, body, contentType, maxAge = 3600) {
      const res = await fetch(`${base}/${bucket}/${file}`, {
        method: 'POST',
        headers: { ...auth, 'content-type': contentType, 'x-upsert': 'true', 'cache-control': `max-age=${maxAge}` },
        body,
      })
      if (!res.ok) throw new Error(`Upload ${file} failed ${res.status}: ${await res.text()}`)
    },
    async getJson(file) {
      const res = await fetch(`${base}/authenticated/${bucket}/${file}`, { headers: auth })
      if (res.status === 400 || res.status === 404) return null
      if (!res.ok) throw new Error(`Read ${file} failed ${res.status}: ${await res.text()}`)
      return res.json()
    },
  }
}

export function folderBucket(dir) {
  return {
    kind: 'folder',
    publicUrl: (file) => '/' + path.relative(process.cwd(), path.join(dir, file)).split(path.sep).join('/'),
    async put(file, body) {
      const target = path.join(dir, file)
      fs.mkdirSync(path.dirname(target), { recursive: true })
      fs.writeFileSync(target, body)
    },
    async getJson(file) {
      const target = path.join(dir, file)
      return fs.existsSync(target) ? JSON.parse(fs.readFileSync(target, 'utf8')) : null
    },
  }
}

const TYPES = {
  '.mp4': 'video/mp4',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
}

// Upload a day's files and add the day to index.json (newest first).
export async function publishPackage(bucket, dir, manifest) {
  const folder = `day-${manifest.day}`
  for (const file of Object.values(manifest.files)) {
    await bucket.put(
      `${folder}/${file}`,
      fs.readFileSync(path.join(dir, file)),
      TYPES[path.extname(file)] || 'application/octet-stream',
    )
  }
  const urls = Object.fromEntries(
    Object.entries(manifest.files).map(([k, f]) => [k, bucket.publicUrl(`${folder}/${f}`)]),
  )
  const index = (await bucket.getJson('index.json')) || []
  const entry = { ...manifest, urls }
  const next = [entry, ...index.filter((d) => d.day !== manifest.day)].sort((a, b) => b.day - a.day)
  const json = JSON.stringify(next.slice(0, 120), null, 1)
  await bucket.put('index.json', json, TYPES['.json'], 60)
  return urls
}
