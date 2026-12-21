// The daily reel and line map, made in the browser: the same pages the
// pipeline renders headless (pipeline/render/reel.html and map.html), loaded
// in an iframe. Preview plays the reel live; export steps it frame by frame,
// draws each frame (sky, 3D view and the HTML overlay) onto a 1080×1920
// canvas, encodes H.264 with WebCodecs and writes an MP4 with mp4-muxer.
// The overlay is captured by drawing it as an SVG <foreignObject> image.
import { ArrayBufferTarget, Muxer } from '../../vendor/mp4-muxer.mjs'

export const REEL_W = 540 // CSS pixels of the reel page; the video is twice that
export const REEL_H = 960
const SCALE = 2
const CODECS = ['avc1.640028', 'avc1.4d0028'] // H.264 High, then Main, level 4.0

// Which H.264 profile this browser can encode at 1080×1920, or null.
export async function videoCodec(fps = 30) {
  if (typeof VideoEncoder === 'undefined') return null
  for (const codec of CODECS) {
    const config = { codec, width: REEL_W * SCALE, height: REEL_H * SCALE, bitrate: 6e6, framerate: fps }
    try {
      if ((await VideoEncoder.isConfigSupported(config)).supported) return codec
    } catch {}
  }
  return null
}

// Load (or reload, for a clean WebGL context) a render page in the iframe.
// Resolves with its window once the page says it is ready.
export function loadPage(iframe, src, readyFlag) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(src + ' did not load')), 30000)
    iframe.onload = () => {
      const win = iframe.contentWindow
      const wait = () => {
        if (win[readyFlag]) {
          clearTimeout(timer)
          resolve(win)
        } else setTimeout(wait, 30)
      }
      wait()
    }
    iframe.src = src + (src.includes('?') ? '&' : '?') + 't=' + Date.now()
  })
}

export const loadReel = (iframe) => loadPage(iframe, 'pipeline/render/reel.html', 'reelReady')

// Play the reel in real time. Returns { info, stop }.
export async function previewReel(iframe, config, { onFrame } = {}) {
  const win = await loadReel(iframe)
  const info = win.reel.init({ ...config, pixelRatio: Math.min(2, devicePixelRatio || 1) })
  const fps = config.fps || 30
  const start = performance.now()
  let last = -1,
    raf = 0,
    stopped = false
  const tick = (now) => {
    if (stopped) return
    const i = Math.min(info.totalFrames - 1, Math.floor(((now - start) / 1000) * fps))
    if (i > last) {
      win.reel.frame(i)
      last = i
      onFrame?.(i, info.totalFrames)
    }
    if (i < info.totalFrames - 1) raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)
  return {
    info,
    stop() {
      stopped = true
      cancelAnimationFrame(raf)
    },
  }
}

// Draws the reel page's HTML overlay (#hud) as an image.
function hudCapture(doc) {
  const css =
    [...doc.querySelectorAll('style')]
      .map((s) => s.textContent)
      .join('\n')
      // The page styles body; inside the image the wrapper takes its place.
      .replace(/(^|[\s,}])body\s*\{/g, '$1.fo {') +
    `.fo { position: relative; width: ${REEL_W}px; height: ${REEL_H}px; overflow: hidden;` +
    ` background: transparent !important; }` +
    ` .fo #hud { position: absolute !important; }`
  const style = css.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  const serializer = new XMLSerializer()
  return async () => {
    const hud = serializer.serializeToString(doc.getElementById('hud'))
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${REEL_W * SCALE}" height="${REEL_H * SCALE}"` +
      ` viewBox="0 0 ${REEL_W} ${REEL_H}"><foreignObject x="0" y="0" width="${REEL_W}" height="${REEL_H}">` +
      `<div xmlns="http://www.w3.org/1999/xhtml" class="fo"><style>${style}</style>${hud}</div>` +
      `</foreignObject></svg>`
    const img = new Image()
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
    await img.decode()
    return img
  }
}

// Render every frame and encode an MP4. Returns { video, cover } as Blobs.
// onProgress(frame, total); isCancelled() is checked between frames.
export async function exportReel(iframe, config, { onProgress, isCancelled = () => false } = {}) {
  const fps = config.fps || 30
  const codec = await videoCodec(fps)
  if (!codec) throw new Error('This browser cannot encode H.264 video. Use a recent Chrome, Edge or Safari.')
  const win = await loadReel(iframe)
  const info = win.reel.init({ ...config, pixelRatio: SCALE })
  const doc = win.document
  const sky = doc.getElementById('sky'),
    game = doc.getElementById('game')
  const W = REEL_W * SCALE,
    H = REEL_H * SCALE
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  const hud = hudCapture(doc)

  const target = new ArrayBufferTarget()
  const muxer = new Muxer({
    target,
    video: { codec: 'avc', width: W, height: H, frameRate: fps },
    fastStart: 'in-memory',
  })
  let failure = null
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => (failure = e),
  })
  encoder.configure({ codec, width: W, height: H, bitrate: 6e6, framerate: fps, avc: { format: 'avc' } })

  const total = config.frames ? Math.min(config.frames, info.totalFrames) : info.totalFrames
  const coverAt = Math.min(total - 1, Math.round(0.9 * fps))
  let cover = null
  try {
    for (let i = 0; i < total; i++) {
      if (isCancelled()) throw new Error('cancelled')
      if (failure) throw failure
      win.reel.frame(i)
      const overlay = await hud()
      ctx.drawImage(sky, 0, 0, W, H)
      ctx.drawImage(game, 0, 0, W, H)
      ctx.drawImage(overlay, 0, 0, W, H)
      if (i === coverAt) cover = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.9))
      const frame = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) })
      encoder.encode(frame, { keyFrame: i % (fps * 2) === 0 })
      frame.close()
      while (encoder.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 1))
      onProgress?.(i + 1, total)
    }
    await encoder.flush()
    if (failure) throw failure
    muxer.finalize()
  } finally {
    if (encoder.state !== 'closed') encoder.close()
  }
  return {
    video: new Blob([target.buffer], { type: 'video/mp4' }),
    cover,
    frames: total,
    seconds: total / fps,
  }
}

// The "every line" poster as a 1080×1350 PNG Blob.
export async function renderMap(iframe, config) {
  const win = await loadPage(iframe, 'pipeline/render/map.html', 'mapReady')
  const result = await win.lineMap.draw({ ...config, pixelRatio: 1 })
  const canvas = win.document.getElementById('map')
  const png = await new Promise((r) => canvas.toBlob(r, 'image/png'))
  return { png, ...result }
}
