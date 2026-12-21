// Renders the daily reel (1080x1920 H.264) from a reel.json made by
// pipeline/daily.mjs. Each frame is stepped in headless Chromium, captured
// and piped to ffmpeg, so output does not depend on machine speed.
//
//   node pipeline/render.mjs out/day-1/reel.json [--out out/day-1/reel.mp4]
//        [--frames 90] [--scale 1] [--music track.mp3]
//   node pipeline/render.mjs out/day-1/reel.json --map   (the line poster)
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { openPage } from './lib/browser.mjs'

export async function renderReel(config, out, opts = {}) {
  const { width = 540, height = 960, scale = 2, quality = 90, frames: limit, music, log = () => {} } = opts
  const fps = config.fps || 30
  const { page, errors, close } = await openPage('pipeline/render/reel.html', { width, height, scale })
  try {
    await page.waitForFunction(() => window.reelReady, null, { timeout: 30000 })
    const info = await page.evaluate((cfg) => window.reel.init(cfg), config)
    if (errors.length) throw new Error('Reel page failed: ' + errors.join('\n'))
    const total = limit ? Math.min(limit, info.totalFrames) : info.totalFrames
    const seconds = total / fps
    log(`Rendering ${total} frames (${seconds.toFixed(1)} s, ${info.players} skiers) → ${out}`)
    fs.mkdirSync(path.dirname(out), { recursive: true })
    const audio = music
      ? ['-i', music, '-af', `afade=t=out:st=${Math.max(0, seconds - 2)}:d=2`]
      : ['-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo']
    const ff = spawn(
      'ffmpeg',
      [
        '-y', '-loglevel', 'error',
        '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
        ...audio,
        '-map', '0:v', '-map', '1:a', '-t', seconds.toFixed(3),
        '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-maxrate', '5M', '-bufsize', '10M',
        '-pix_fmt', 'yuv420p',
        '-profile:v', 'high', '-r', String(fps),
        '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart',
        out,
      ],
      { stdio: ['pipe', 'inherit', 'inherit'] },
    )
    const exited = once(ff, 'exit')
    const coverAt = Math.min(total - 1, Math.round(config.coverSecond ?? 0.9) * fps)
    const started = Date.now()
    for (let i = 0; i < total; i++) {
      await page.evaluate((n) => window.reel.frame(n), i)
      const jpeg = await page.screenshot({ type: 'jpeg', quality })
      if (i === coverAt && opts.cover) fs.writeFileSync(opts.cover, jpeg)
      if (!ff.stdin.write(jpeg)) await once(ff.stdin, 'drain')
      if (i % (fps * 5) === 0 || i === total - 1) {
        const rate = (i + 1) / ((Date.now() - started) / 1000)
        log(`  frame ${i + 1}/${total} · ${rate.toFixed(1)} fps`)
      }
    }
    ff.stdin.end()
    const [code] = await exited
    if (code !== 0) throw new Error('ffmpeg exited with ' + code)
    if (errors.length) throw new Error('Reel page errors: ' + errors.join('\n'))
    return { frames: total, seconds, out }
  } finally {
    await close()
  }
}

// The "every line" poster, 1080x1350 PNG.
export async function renderMap(config, out) {
  const { page, errors, close } = await openPage('pipeline/render/map.html', {
    width: 1080,
    height: 1350,
    scale: 1,
  })
  try {
    await page.waitForFunction(() => window.mapReady, null, { timeout: 30000 })
    const info = await page.evaluate((cfg) => window.lineMap.draw(cfg), config)
    if (errors.length) throw new Error('Map page failed: ' + errors.join('\n'))
    fs.mkdirSync(path.dirname(out), { recursive: true })
    await page.screenshot({ path: out })
    return info
  } finally {
    await close()
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      out: { type: 'string' },
      frames: { type: 'string' },
      scale: { type: 'string', default: '2' },
      music: { type: 'string' },
      map: { type: 'boolean' },
    },
  })
  const input = positionals[0]
  if (!input) throw new Error('Usage: node pipeline/render.mjs reel.json [--out reel.mp4]')
  const config = JSON.parse(fs.readFileSync(input, 'utf8'))
  if (values.map) {
    const out = values.out || path.join(path.dirname(input), 'lines.png')
    console.log(await renderMap(config, out), '→', out)
    process.exit(0)
  }
  const out = values.out || path.join(path.dirname(input), 'reel.mp4')
  await renderReel(config, out, {
    frames: values.frames && Number(values.frames),
    scale: Number(values.scale),
    music: values.music,
    cover: path.join(path.dirname(out), 'cover.jpg'),
    log: console.log,
  })
}
