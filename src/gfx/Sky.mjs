import { randomStream } from './Random.mjs'

// The distant sky is a 360° panorama on a cylinder that rides with the camera:
// it follows the camera's position but not its rotation, so when the camera
// turns (menu orbit, broadcast shots) the mountains swing past like real
// faraway scenery instead of sticking to the screen.
//
// The theme's sky is authored in screen terms for the race view: x and y as
// fractions of the screen with the camera facing downhill at the race pitch.
// The panorama keeps that framing: straight ahead it looks as authored, and the
// sky continues seamlessly all the way round.
const DOME_RADIUS = 60
const OVERSCAN = 0.35 // extra screen heights painted above and below
const MAX_DOME_PIXELS = 8e6

export function createSkyDome(scene, renderer) {
  const canvas = document.createElement('canvas')
  const texture = new THREE.CanvasTexture(canvas)
  texture.minFilter = THREE.LinearFilter
  texture.generateMipmaps = false
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    side: THREE.DoubleSide,
    fog: false,
    depthTest: false,
    depthWrite: false,
  })
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material)
  mesh.renderOrder = -1000
  mesh.frustumCulled = false
  scene.add(mesh)
  return {
    mesh,
    // Repaint for the current window. fov and pitch describe the view the
    // theme was authored for (vertical fov in degrees, pitch in radians).
    paint(sky, fov, pitch) {
      const maxWidth = Math.min(renderer.capabilities.maxTextureSize, 8192)
      const layout = paintPanorama(canvas, sky, fov, maxWidth)
      mesh.geometry.dispose()
      mesh.geometry = domeGeometry(layout, pitch)
      texture.needsUpdate = true
    },
    follow(camera) {
      mesh.position.copy(camera.position)
    },
  }
}

// Paint the panorama. Returns its layout in screen units: w and h are the
// screen, f the focal length, around the full circle in the same units.
function paintPanorama(canvas, sky, fov, maxWidth) {
  const w = innerWidth,
    h = innerHeight
  const f = h / 2 / Math.tan((fov * Math.PI) / 360)
  const around = 2 * Math.PI * f
  const top = -OVERSCAN * h,
    tall = h * (1 + 2 * OVERSCAN)
  const want = Math.min(Math.max(1.5, devicePixelRatio), 2.5)
  const scale = Math.min(want, maxWidth / around, Math.sqrt(MAX_DOME_PIXELS / (around * tall)))
  canvas.width = Math.round(around * scale)
  canvas.height = Math.round(tall * scale)
  const ctx = canvas.getContext('2d')
  ctx.setTransform(scale, 0, 0, scale, 0, -top * scale)
  const view = { w, h, f, around, top, bottom: top + tall, portrait: w < h }
  // Screen x in the authored view to panorama x, with straight ahead in the middle.
  view.at = (x) => around / 2 + f * Math.atan((x - w / 2) / f)
  paintSkyLayers(ctx, sky, view)
  return view
}

// A whole number of cycles round the panorama, close to `perScreen` cycles per screen width.
function cyclesAround(view, perScreen) {
  return Math.max(1, Math.round((perScreen * view.around) / view.w))
}

function paintSkyLayers(ctx, sky, view) {
  const { w, h, around, top, bottom } = view
  const tall = view.portrait
  const grad = ctx.createLinearGradient(0, 0, 0, h * sky.horizon)
  for (const [at, color] of sky.stops) grad.addColorStop(at, color)
  ctx.fillStyle = grad
  ctx.fillRect(0, top, around, bottom - top)

  const stars = sky.stars
  if (stars) {
    const rand = randomStream(stars.seed ?? 17)
    const count = Math.round((stars.count * around) / w)
    for (let i = 0; i < count; i++) {
      const sx = rand() * around,
        sy = h * stars.band * rand() ** 1.4,
        r = 0.6 + rand() * 1.4
      ctx.fillStyle = withAlpha(stars.color, 0.35 + rand() * 0.6)
      ctx.fillRect(sx, sy, r, r)
    }
  }

  // Northern lights: soft curtains of light hanging from a wavering line.
  const aurora = sky.aurora
  if (aurora) {
    const rand = randomStream(aurora.seed ?? 5)
    const turn = (perScreen) => (cyclesAround(view, perScreen) * Math.PI * 2) / around
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    for (const [k, band] of aurora.bands.entries()) {
      const phase = rand() * 6,
        base = h * band.y,
        amp = h * band.amp
      const wave = turn(band.waves),
        ripple = turn(17 / (2 * Math.PI)),
        swell = turn(9 / (2 * Math.PI)),
        shimmer = turn(31 / (2 * Math.PI))
      const step = Math.max(1, w / 360)
      for (let x = 0; x < around; x += step) {
        const y = base + amp * Math.sin(x * wave + phase) + amp * 0.4 * Math.sin(x * ripple + k)
        const tall = h * band.tall * (0.55 + 0.45 * Math.sin(x * swell + phase * 2) ** 2)
        const glow = band.alpha * (0.5 + 0.5 * Math.sin(x * shimmer + phase) ** 2)
        const g = ctx.createLinearGradient(0, y, 0, y - tall)
        g.addColorStop(0, withAlpha(band.color, glow))
        g.addColorStop(0.25, withAlpha(band.color, glow * 0.7))
        g.addColorStop(1, withAlpha(band.top ?? band.color, 0))
        ctx.fillStyle = g
        ctx.fillRect(x, y - tall, step + 0.5, tall)
      }
    }
    ctx.restore()
  }

  const sun = sky.sun
  if (sun) {
    const x = view.at(w * sun.x),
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
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
    }
    ctx.fillStyle = sun.color
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }

  const comet = sky.comet
  if (comet) {
    const x = view.at(w * comet.x),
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
    const count = Math.round((clouds.count * around) / w)
    for (let i = 0; i < count; i++) {
      const cw = w * (0.08 + rand() * 0.12)
      const cx = cw + rand() * (around - 2 * cw),
        cy = h * (clouds.band[0] + rand() * (clouds.band[1] - clouds.band[0]))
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

  for (const ridge of sky.ridges) paintRidge(ctx, view, ridge)

  const mist = sky.mist
  const fade = ctx.createLinearGradient(0, h * mist.from, 0, h * mist.to)
  fade.addColorStop(0, withAlpha(mist.color, 0))
  fade.addColorStop(1, mist.color)
  ctx.fillStyle = fade
  ctx.fillRect(0, h * mist.from, around, bottom - h * mist.from)
}

// The cylinder: each painted row sits at the elevation where the authored view
// (camera at `pitch`) saw it, so the sky straight ahead matches the theme.
// Caps above and below stretch the top and bottom rows to cover steep looks.
function domeGeometry(view, pitch) {
  const { h, f, top, bottom } = view
  const R = DOME_RADIUS,
    sides = 128,
    rows = 40
  const ring = [[1.35, 1]]
  for (let j = 0; j <= rows; j++) {
    const y = top + ((bottom - top) * j) / rows
    ring.push([pitch + Math.atan((h / 2 - y) / f), 1 - j / rows])
  }
  ring.push([-1.35, 0])
  const pos = [],
    uv = [],
    index = []
  for (const [e, v] of ring)
    for (let i = 0; i <= sides; i++) {
      const u = i / sides,
        a = (u - 0.5) * Math.PI * 2
      pos.push(R * Math.sin(a), R * Math.tan(e), -R * Math.cos(a))
      uv.push(u, v)
    }
  for (let j = 0; j < ring.length - 1; j++)
    for (let i = 0; i < sides; i++) {
      const a = j * (sides + 1) + i,
        b = a + sides + 1
      index.push(a, b, a + 1, a + 1, b, b + 1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  return g
}

function paintRidge(ctx, view, r) {
  const { w, h, around, bottom } = view
  const tall = view.portrait
  const rand = randomStream(r.seed)
  const freq = tall ? r.freq * 0.46 : r.freq
  const n = Math.round(((tall ? 40 : 90) * around) / w)
  const peaks = cyclesAround(view, freq),
    swells = cyclesAround(view, 0.65)
  const top = (tall ? 0.06 : 0) + r.base - r.amp
  const line = []
  const phase = rand()
  for (let i = 0; i < n; i++) {
    const t = i / n
    const saw = Math.abs(((t * peaks + phase) % 1) - 0.5) * 2
    const swell = 0.5 + 0.5 * Math.sin(t * Math.PI * 2 * swells + phase * 6)
    line.push([
      t * around,
      h * (top + r.amp * (saw * 0.75 + (1 - swell) * 0.35) + rand() * 0.02),
    ])
  }
  // The last point repeats the first one turn later, so the ridge wraps seamlessly.
  const wrap = (pts) => (pts.push([pts[0][0] + around, pts[0][1]]), pts)
  wrap(line)
  // Six bands of jittered facets give a cut-paper, low-poly mountain face.
  // Faces that rise toward the sun (on the right) catch light.
  const rows = 6
  let upper = line
  for (let j = 1; j <= rows; j++) {
    const lower = wrap(
      upper.slice(0, n).map(([x, y]) => [
        x + (rand() - 0.53) * w * 0.03,
        y + h * (0.04 + rand() * 0.04),
      ]),
    )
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
      // Facets at the seam are drawn a turn early or late as well, so jitter never leaves a gap.
      const copies = i <= 2 ? [0, around] : i >= n - 1 ? [0, -around] : [0]
      for (const dx of copies) {
        facet(ctx, a, b, d, c1, dx)
        facet(ctx, d, c, b, c2, dx)
      }
    }
    if (r.trees && j === rows - 2) paintTreeline(ctx, lower, h, r.trees, rand)
    upper = lower
  }
  // Fill everything below the last band so nearer layers never show gaps.
  ctx.fillStyle = r.forest || r.shade
  ctx.beginPath()
  ctx.moveTo(upper[0][0], bottom)
  for (const [x, y] of upper) ctx.lineTo(x, y - 1)
  ctx.lineTo(upper[n][0], bottom)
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

function facet(ctx, a, b, c, color, dx = 0) {
  ctx.fillStyle = ctx.strokeStyle = color
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(a[0] + dx, a[1])
  ctx.lineTo(b[0] + dx, b[1])
  ctx.lineTo(c[0] + dx, c[1])
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
}

function withAlpha(hex, alpha) {
  const c = new THREE.Color(hex)
  return `rgba(${(c.r * 255) | 0},${(c.g * 255) | 0},${(c.b * 255) | 0},${alpha})`
}
