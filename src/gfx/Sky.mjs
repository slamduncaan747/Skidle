import { randomStream } from './Random.mjs'

// Paint the distant sky once per resize from a theme's sky description.
// The chase camera always faces downhill, so a static backdrop reads as depth.
export function paintSky(canvas, sky) {
  const scale = Math.min(Math.max(1.5, devicePixelRatio), 2.5)
  const w = (canvas.width = innerWidth * scale),
    h = (canvas.height = innerHeight * scale)
  const tall = w < h
  const ctx = canvas.getContext('2d')
  const grad = ctx.createLinearGradient(0, 0, 0, h * sky.horizon)
  for (const [at, color] of sky.stops) grad.addColorStop(at, color)
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)

  const stars = sky.stars
  if (stars) {
    const rand = randomStream(stars.seed ?? 17)
    for (let i = 0; i < stars.count; i++) {
      const sx = rand() * w,
        sy = h * stars.band * rand() ** 1.4,
        r = (0.6 + rand() * 1.4) * scale
      ctx.fillStyle = withAlpha(stars.color, 0.35 + rand() * 0.6)
      ctx.fillRect(sx, sy, r, r)
    }
  }

  // Northern lights: soft curtains of light hanging from a wavering line.
  const aurora = sky.aurora
  if (aurora) {
    const rand = randomStream(aurora.seed ?? 5)
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    for (const [k, band] of aurora.bands.entries()) {
      const phase = rand() * 6,
        base = h * band.y,
        amp = h * band.amp
      const step = Math.max(2, w / 360)
      for (let x = 0; x < w; x += step) {
        const t = x / w
        const y = base + amp * Math.sin(t * band.waves * Math.PI * 2 + phase) + amp * 0.4 * Math.sin(t * 17 + k)
        const tall = h * band.tall * (0.55 + 0.45 * Math.sin(t * 9 + phase * 2) ** 2)
        const glow = band.alpha * (0.5 + 0.5 * Math.sin(t * 31 + phase) ** 2)
        const g = ctx.createLinearGradient(0, y, 0, y - tall)
        g.addColorStop(0, withAlpha(band.color, glow))
        g.addColorStop(0.25, withAlpha(band.color, glow * 0.7))
        g.addColorStop(1, withAlpha(band.top ?? band.color, 0))
        ctx.fillStyle = g
        ctx.fillRect(x, y - tall, step + 1, tall)
      }
    }
    ctx.restore()
  }

  const sun = sky.sun
  if (sun) {
    const x = w * sun.x,
      y = h * (tall ? sun.y * 1.4 : sun.y),
      r = Math.min(w, h) * sun.size
    for (const [radius, alpha] of [
      [r * 9, 0.35],
      [r * 4, 0.6],
    ]) {
      const halo = ctx.createRadialGradient(x, y, r * 0.8, x, y, radius)
      halo.addColorStop(0, withAlpha(sun.glow, alpha))
      halo.addColorStop(1, withAlpha(sun.glow, 0))
      ctx.fillStyle = halo
      ctx.fillRect(0, 0, w, h)
    }
    ctx.fillStyle = sun.color
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }

  const comet = sky.comet
  if (comet) {
    const x = w * comet.x,
      y = h * comet.y,
      len = w * comet.length,
      a = comet.angle
    const tx = x - Math.cos(a) * len,
      ty = y - Math.sin(a) * len
    const tail = ctx.createLinearGradient(x, y, tx, ty)
    tail.addColorStop(0, withAlpha(comet.color, 0.95))
    tail.addColorStop(1, withAlpha(comet.color, 0))
    const nx = -Math.sin(a),
      ny = Math.cos(a),
      wide = Math.min(w, h) * 0.012
    ctx.fillStyle = tail
    ctx.beginPath()
    ctx.moveTo(x + nx * wide, y + ny * wide)
    ctx.lineTo(tx + nx * wide * 3, ty + ny * wide * 3)
    ctx.lineTo(tx - nx * wide * 3, ty - ny * wide * 3)
    ctx.lineTo(x - nx * wide, y - ny * wide)
    ctx.fill()
    const head = ctx.createRadialGradient(x, y, 0, x, y, wide * 4)
    head.addColorStop(0, '#ffffff')
    head.addColorStop(1, withAlpha(comet.color, 0))
    ctx.fillStyle = head
    ctx.fillRect(x - wide * 4, y - wide * 4, wide * 8, wide * 8)
  }

  const clouds = sky.clouds
  if (clouds) {
    const rand = randomStream(911)
    for (let i = 0; i < clouds.count; i++) {
      const cx = rand() * w,
        cy = h * (clouds.band[0] + rand() * (clouds.band[1] - clouds.band[0]))
      const cw = w * (0.08 + rand() * 0.12)
      for (let k = 0; k < 6; k++) {
        const px = cx + (rand() - 0.5) * cw,
          py = cy + (rand() - 0.5) * cw * 0.12,
          pr = cw * (0.18 + rand() * 0.2)
        const puff = ctx.createRadialGradient(px, py, 0, px, py, pr)
        puff.addColorStop(0, withAlpha(clouds.color, clouds.alpha * 0.6))
        puff.addColorStop(1, withAlpha(clouds.color, 0))
        ctx.fillStyle = puff
        ctx.save()
        ctx.translate(px, py)
        ctx.scale(1, 0.35)
        ctx.translate(-px, -py)
        ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2)
        ctx.restore()
      }
    }
  }

  for (const ridge of sky.ridges) paintRidge(ctx, w, h, tall, ridge)

  const mist = sky.mist
  const fade = ctx.createLinearGradient(0, h * mist.from, 0, h * mist.to)
  fade.addColorStop(0, withAlpha(mist.color, 0))
  fade.addColorStop(1, mist.color)
  ctx.fillStyle = fade
  ctx.fillRect(0, h * mist.from, w, h)
}

function paintRidge(ctx, w, h, tall, r) {
  const rand = randomStream(r.seed)
  const n = tall ? 40 : 90,
    freq = tall ? r.freq * 0.46 : r.freq
  const top = (tall ? 0.06 : 0) + r.base - r.amp
  const line = []
  const phase = rand()
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const saw = Math.abs(((t * freq + phase) % 1) - 0.5) * 2
    const swell = 0.5 + 0.5 * Math.sin(t * Math.PI * 1.3 + phase * 6)
    line.push([
      t * w,
      h * (top + r.amp * (saw * 0.75 + (1 - swell) * 0.35) + rand() * 0.02),
    ])
  }
  // Six bands of jittered facets give a cut-paper, low-poly mountain face.
  // Faces that rise toward the sun (on the right) catch light.
  const rows = 6
  let upper = line
  for (let j = 1; j <= rows; j++) {
    const lower = upper.map(([x, y]) => [
      x + (rand() - 0.53) * w * 0.03,
      y + h * (0.04 + rand() * 0.04),
    ])
    const high = 1 - j / rows
    for (let i = 1; i <= n; i++) {
      const a = upper[i - 1],
        b = upper[i],
        c = lower[i],
        d = lower[i - 1]
      const lit = b[1] < a[1]
      const snowy = high >= 1 - r.snowline * 1.4
      let c1 = lit ? (snowy ? r.lit : r.mid) : snowy ? r.mid : r.shade
      let c2 = snowy && j < 2 && lit ? r.mid : r.shade
      // Exposed rock below the snowline on steep shaded faces.
      if (r.rock && !snowy && !lit && rand() < 0.45) c1 = r.rock
      if (r.forest && j >= rows - 1) c1 = c2 = r.forest
      facet(ctx, a, b, d, c1)
      facet(ctx, d, c, b, c2)
    }
    if (r.trees && j === rows - 2) paintTreeline(ctx, lower, h, r.trees, rand)
    upper = lower
  }
  // Fill everything below the last band so nearer layers never show gaps.
  ctx.fillStyle = r.forest || r.shade
  ctx.beginPath()
  ctx.moveTo(0, h)
  for (const [x, y] of upper) ctx.lineTo(x, y - 1)
  ctx.lineTo(w, h)
  ctx.fill()
}

// A soft band of tiny spruce silhouettes along a ridge band.
function paintTreeline(ctx, line, h, color, rand) {
  ctx.fillStyle = color
  for (let i = 1; i < line.length; i++) {
    const [x0, y0] = line[i - 1],
      [x1, y1] = line[i]
    for (let k = 0; k < 5; k++) {
      const t = rand(),
        x = x0 + (x1 - x0) * t,
        y = y0 + (y1 - y0) * t + h * 0.012
      const tall = h * (0.012 + rand() * 0.014),
        half = tall * 0.32
      ctx.beginPath()
      ctx.moveTo(x - half, y)
      ctx.lineTo(x, y - tall)
      ctx.lineTo(x + half, y)
      ctx.fill()
    }
  }
}

function facet(ctx, a, b, c, color) {
  ctx.fillStyle = ctx.strokeStyle = color
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(a[0], a[1])
  ctx.lineTo(b[0], b[1])
  ctx.lineTo(c[0], c[1])
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
}

function withAlpha(hex, alpha) {
  const c = new THREE.Color(hex)
  return `rgba(${(c.r * 255) | 0},${(c.g * 255) | 0},${(c.b * 255) | 0},${alpha})`
}
