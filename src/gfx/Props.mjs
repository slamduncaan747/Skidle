// The prop catalog. Each builder draws one placement into a chunk context.
// A placement is plain data: { prop, d, x | offset, ...params }, where d is the
// downhill distance in metres and x is the lateral position (positive right).
// Ranged props such as barriers use { from, to } instead of d and are called
// once per chunk with ctx.from and ctx.to clipped to that chunk.
//
// ctx: { h(x, d), mid(d), lit, glow, shade, color(name), rand(), blob(...),
//        ground(x, d, lift), from, to }
// lit and glow are MeshBuilders: lit is shaded by the sun, glow ignores light.
//
// The look is quiet backcountry: timber, rope, cloth, granite, spruce and snow.
// Race markers stay readable through shape and a few muted cloth colours.

import { pathX } from './Path.mjs'

export const props = {}

// Register a builder. A level designer can list props.* to offer a palette.
// extent(placement) returns [from, to] for props that span several metres.
export function defineProp(name, build, defaults = {}, extent) {
  props[name] = { build, defaults, extent }
}

const TAU = Math.PI * 2

// A wooden post or log between two points, as a thin cylinder.
function log(builder, a, b, radius, color) {
  builder.segment(a, b, radius, color)
}

// A rope from a to b that sags in the middle; calls each(from, to) per segment.
function rope(builder, a, b, sag, color, each) {
  const n = 8
  let prev = a
  for (let i = 1; i <= n; i++) {
    const t = i / n
    const p = [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t),
      a[2] + (b[2] - a[2]) * t,
    ]
    log(builder, prev, p, 0.02, color)
    if (each) each(prev, p)
    prev = p
  }
}

// A small triangular pennant hanging below a point.
function pennant(builder, at, along, color) {
  const [x, y, z] = at
  builder.tri([x, y, z], [x + along, y, z], [x + along * 0.5, y - 0.65, z], color)
}

defineProp(
  'pine',
  (ctx, p) => {
    const { x, d, h: size } = p
    const y = (p.y ?? ctx.h(x, d)) - 0.15,
      z = -d
    const tones = ctx.color('pine')
    const tone = new THREE.Color(tones[Math.floor(ctx.rand() * tones.length)])
    const dark = tone.clone().multiplyScalar(0.6)
    const spin = ctx.rand() * TAU,
      lean = (ctx.rand() - 0.5) * 0.05
    ctx.lit.shape('cyl:6', { x, y, z, sx: 0.06 * size, sy: 0.22 * size, sz: 0.06 * size }, ctx.color('bark'))
    const tiers = p.tiers,
      snow = ctx.color('pineSnow')
    // Plump, overlapping tiers read as a soft, slightly storybook spruce.
    for (let k = 0; k < tiers; k++) {
      const t = k / tiers
      const radius = size * (0.33 - t * 0.24) * (0.94 + ctx.rand() * 0.12)
      const tall = size * (0.36 - t * 0.1),
        base = y + size * (0.12 + t * 0.7)
      const pose = { x, y: base, z, sx: radius, sy: tall, sz: radius, ry: spin + k * 0.7, rz: lean }
      ctx.lit.shape('cone:9', pose, tone, (v, c) => c.lerp(dark, (1 - v.y) * 0.55))
      if (p.snow > 0) {
        const f = 0.4 + p.snow * 0.22
        ctx.lit.shape(
          'cone:9',
          { ...pose, y: base + tall * (1 - f) + 0.015 * size, sx: radius * f * 1.08, sy: tall * f, sz: radius * f * 1.08 },
          snow,
        )
      }
    }
    if (p.y == null) ctx.blob(x - size * 0.26, d - size * 0.2, size * 0.17, size * 0.42)
  },
  { h: 8, tiers: 5, snow: 1 },
)

// A low shrub buried in snow, with a few dark sprigs poking through.
defineProp(
  'bush',
  (ctx, p) => {
    const { x, d, s } = p,
      y = ctx.h(x, d),
      z = -d
    const tones = ctx.color('pine')
    const green = tones[Math.floor(ctx.rand() * tones.length)]
    for (let k = 0; k < 3; k++) {
      const a = ctx.rand() * TAU,
        r = s * 0.35
      ctx.lit.shape('cone:6', { x: x + Math.cos(a) * r, y: y + s * 0.15, z: z + Math.sin(a) * r, sx: s * 0.28, sy: s * 0.75, sz: s * 0.28 }, green)
    }
    ctx.lit.shape('ball:9', { x, y: y - s * 0.12, z, sx: s * 0.9, sy: s * 0.45, sz: s * 0.8 }, ctx.color('pineSnow'))
    ctx.blob(x - s * 0.4, d - s * 0.3, s * 0.6, s * 0.9)
  },
  { s: 1 },
)

defineProp(
  'rock',
  (ctx, p) => {
    const { x, d, s } = p
    const stone = ctx.color('rock'),
      snow = new THREE.Color(ctx.color('pineSnow'))
    // A small cluster of granite boulders, dusted with snow on their tops.
    // solo: a single boulder, sized to what the race collides with.
    const parts = p.solo ? 1 : 1 + Math.floor(ctx.rand() * 3)
    for (let k = 0; k < parts; k++) {
      const r = s * (k ? 0.45 + ctx.rand() * 0.3 : 1)
      const ox = k ? (ctx.rand() - 0.5) * s * 2.2 : 0,
        od = k ? (ctx.rand() - 0.5) * s * 1.6 : 0
      ctx.lit.shape(
        'rock',
        { x: x + ox, y: ctx.h(x + ox, d + od) + r * 0.25, z: -d - od, sx: r * 1.15, sy: r * 0.85, sz: r, ry: ctx.rand() * TAU, rx: (ctx.rand() - 0.5) * 0.5 },
        stone,
        (v, c) => {
          if (v.y > 0.35) c.lerp(snow, 0.9)
        },
      )
    }
    ctx.blob(x - s * 0.5, d - s * 0.3, s * 1.1, s * 1.5)
  },
  { s: 1.2 },
)

// A tree island: a mound of snow-capped granite with spruces growing on it.
// size sets the height of the tallest tree, width the radius of the mound.
defineProp(
  'spire',
  (ctx, p) => {
    const { x, d, size, width } = p,
      z = -d
    const stone = new THREE.Color(ctx.color('rock')),
      snow = new THREE.Color(ctx.color('pineSnow'))
    const base = ctx.h(x, d)
    for (let k = 0; k < 3; k++) {
      const a = ctx.rand() * TAU,
        off = k ? width * 0.45 : 0
      const r = width * (k ? 0.55 + ctx.rand() * 0.25 : 0.95)
      const bx = x + Math.cos(a) * off,
        bd = d + Math.sin(a) * off
      ctx.lit.shape(
        'rock',
        { x: bx, y: base + r * 0.15, z: -bd, sx: r * 1.1, sy: r * 0.75, sz: r, ry: ctx.rand() * TAU },
        stone.clone().multiplyScalar(0.95 + ctx.rand() * 0.15),
        (v, c) => {
          if (v.y > 0.15) c.lerp(snow, 0.92)
        },
      )
    }
    if (p.tree) {
      const top = base + width * 0.55
      props.pine.build(ctx, { ...props.pine.defaults, x, d, h: size, y: top })
      props.pine.build(ctx, { ...props.pine.defaults, x: x + width * 0.5, d: d + width * 0.3, h: size * 0.6, y: top - 0.4 })
    }
    ctx.blob(x - size * 0.25, d - size * 0.2, width * 1.3, size * 0.4)
  },
  { size: 8, width: 3.4, tree: true },
)

// A snug log cabin with a heavy snow roof and warm windows. ry turns it.
defineProp(
  'cabin',
  (ctx, p) => {
    const { x, d, s, ry } = p,
      z = -d
    const y = Math.min(ctx.h(x - 2 * s, d), ctx.h(x + 2 * s, d), ctx.h(x, d - 2 * s), ctx.h(x, d + 2 * s)) - 0.2
    const wood = new THREE.Color(ctx.color('wood')),
      dark = new THREE.Color(ctx.color('woodDark')),
      snow = ctx.color('pineSnow')
    const c = Math.cos(ry),
      sn = Math.sin(ry)
    const at = (u, v, w) => [x + (u * c + w * sn) * s, y + v * s, z + (-u * sn + w * c) * s]
    const box = (u, v, w, sx, sy, sz, color, layer = ctx.lit) => {
      const [px, py, pz] = at(u, v, w)
      layer.shape('box', { x: px, y: py, z: pz, sx: sx * s, sy: sy * s, sz: sz * s, ry }, color)
    }
    box(0, 0, 0, 3.6, 2.5, 3.2, dark)
    // Log courses on the front and back walls, with crossing log ends.
    for (let k = 0; k < 6; k++) {
      const v = 0.22 + k * 0.4
      for (const w of [-1.62, 1.62]) log(ctx.lit, at(-2.05, v, w), at(2.05, v, w), 0.2 * s, k % 2 ? dark : wood)
      for (const u of [-1.82, 1.82]) log(ctx.lit, at(u, v + 0.2, -1.95), at(u, v + 0.2, 1.95), 0.2 * s, k % 2 ? wood : dark)
    }
    for (const w of [-1.6, 1.6]) ctx.lit.tri(at(-1.95, 2.5, w), at(1.95, 2.5, w), at(0, 3.75, w), wood)
    // A thick, rounded snow roof that overhangs every side.
    for (const side of [-1, 1]) {
      const e0 = at(side * 2.55, 2.2, -2.15),
        e1 = at(side * 2.55, 2.2, 2.15),
        r0 = at(0, 4.05, -2.15),
        r1 = at(0, 4.05, 2.15)
      ctx.lit.quad(e0, e1, r1, r0, snow)
      ctx.lit.quad(at(side * 2.6, 1.92, -2.15), at(side * 2.6, 1.92, 2.15), e1, e0, snow)
    }
    for (const w of [-2.15, 2.15]) ctx.lit.tri(at(-2.55, 2.2, w), at(2.55, 2.2, w), at(0, 4.05, w), snow)
    box(1.1, 3.1, 0.6, 0.5, 1.2, 0.5, ctx.color('rock'))
    box(1.1, 4.25, 0.6, 0.62, 0.2, 0.62, snow)
    for (const u of [-1.05, 1.05]) box(u, 1.05, 1.68, 0.7, 0.6, 0.05, ctx.color('window'), ctx.glow)
    box(0, 0, 1.68, 0.75, 1.5, 0.06, dark)
    ctx.blob(x - 2.5 * s, d - 2 * s, 3 * s, 3.5 * s)
  },
  { s: 1, ry: 0 },
)

// Bamboo boundary wand with a small orange pennant.
defineProp(
  'pistePole',
  (ctx, p) => {
    const { x, d } = p,
      y = ctx.h(x, d),
      z = -d
    ctx.lit.shape('cyl:5', { x, y: y - 0.1, z, sx: 0.035, sy: 1.9, sz: 0.035 }, ctx.color('pole'))
    const side = x < ctx.mid(d) ? 1 : -1
    ctx.glow.tri([x, y + 1.78, z], [x, y + 1.38, z], [x + side * 0.42, y + 1.58, z], ctx.color(p.color))
  },
  { color: 'orange' },
)

// A race gate: two slim poles with a cloth panel on the side you must not pass.
defineProp(
  'slalomGate',
  (ctx, p) => {
    const { x, d } = p,
      z = -d
    const dir = p.side === 'LEFT' ? 1 : -1
    const col = new THREE.Color(ctx.color(p.color))
    const outer = x + dir * 2.1
    for (const px of [x, outer]) {
      const y = ctx.h(px, d)
      ctx.lit.shape('cyl:7', { x: px, y: y - 0.2, z, sx: 0.045, sy: 3.1, sz: 0.045 }, col)
      ctx.lit.shape('ball:7', { x: px, y: y + 2.92, z, s: 0.07 }, ctx.color('white'))
      ctx.lit.shape('ball:8', { x: px, y: y - 0.12, z, sx: 0.4, sy: 0.18, sz: 0.4 }, ctx.color('pineSnow'))
    }
    const y = Math.max(ctx.h(x, d), ctx.h(outer, d))
    // The cloth sags a little; alternate panels catch the light differently.
    const top = y + 2.75,
      low = y + 1.75,
      sag = 0.12
    const fold = col.clone().multiplyScalar(0.85)
    const n = 4
    for (let i = 0; i < n; i++) {
      const u0 = i / n,
        u1 = (i + 1) / n
      const x0 = x + (outer - x) * u0,
        x1 = x + (outer - x) * u1
      const s0 = sag * 4 * u0 * (1 - u0),
        s1 = sag * 4 * u1 * (1 - u1)
      ctx.lit.quad([x0, top - s0, z], [x1, top - s1, z], [x1, low - s1, z], [x0, low - s0, z], i % 2 ? fold : col)
    }
    ctx.blob((x + outer) / 2 - 0.8, d - 0.4, 1.3, 0.3, 0)
  },
  { side: 'LEFT', color: 'red' },
)

// A pass-through gate: two timber posts with lanterns and a string of cloth
// bunting between them. r is the half width of the opening.
defineProp(
  'ringArch',
  (ctx, p) => {
    const { x, d, r } = p,
      z = -d
    const flags = ctx.color('bunting')
    const tops = []
    for (const side of [-1, 1]) {
      const px = x + side * (r + 0.1),
        y = ctx.h(px, d)
      ctx.lit.shape('cyl:7', { x: px, y: y - 0.4, z, sx: 0.13, sy: 4.6, sz: 0.13 }, ctx.color('wood'))
      ctx.lit.shape('ball:8', { x: px, y, z, sx: 0.55, sy: 0.3, sz: 0.55 }, ctx.color('pineSnow'))
      ctx.lit.shape('box', { x: px, y: y + 4.18, z, sx: 0.34, sy: 0.08, sz: 0.34 }, ctx.color('woodDark'))
      ctx.glow.shape('box', { x: px, y: y + 4.26, z, sx: 0.2, sy: 0.3, sz: 0.2 }, ctx.color('window'))
      ctx.lit.shape('cone:4', { x: px, y: y + 4.56, z, sx: 0.26, sy: 0.24, sz: 0.26, ry: Math.PI / 4 }, ctx.color('woodDark'))
      tops.push([px, y + 4.0, z])
    }
    let k = 0
    rope(ctx.lit, tops[0], tops[1], 0.9, ctx.color('rope'), (a, b) => {
      for (const t of [0.1, 0.55]) {
        const at = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2]]
        pennant(ctx.lit, at, (b[0] - a[0]) * 0.42, flags[k++ % flags.length])
      }
    })
    for (const [px] of tops) ctx.blob(px - 0.9, d - 0.6, 0.25, 1.6)
  },
  { r: 4.5 },
)

// A natural arch of glacier ice with a snow crust. Several in a row form a
// tunnel. Faces are jittered so the band reads as carved, not manufactured.
defineProp(
  'tunnelArch',
  (ctx, p) => {
    const { x, d, r, width, depth } = p,
      y = ctx.h(x, d),
      z = -d,
      segs = 16
    const ice = new THREE.Color(ctx.color(p.color)),
      deep = ice.clone().multiplyScalar(0.78),
      snow = new THREE.Color(ctx.color('pineSnow'))
    const wobble = []
    for (let i = 0; i <= segs; i++) wobble.push((ctx.rand() - 0.5) * width * 1.1)
    const pt = (i, radius, back) => {
      const a = (Math.PI * i) / segs,
        R = radius + (radius > r ? wobble[i] : wobble[i] * 0.3)
      return [x + R * Math.cos(a), y - 0.8 + R * Math.sin(a), z - back]
    }
    for (let i = 0; i < segs; i++) {
      const R = r + width
      // Snow piles up on the upper half of the arch.
      const high = Math.sin((Math.PI * (i + 0.5)) / segs)
      const tint = ice.clone().multiplyScalar(0.92 + ctx.rand() * 0.12).lerp(snow, Math.max(0, high - 0.55) * 1.6)
      ctx.lit.quad(pt(i, r, 0), pt(i + 1, r, 0), pt(i + 1, R, 0), pt(i, R, 0), tint)
      ctx.lit.quad(pt(i, r, 0), pt(i, r, depth), pt(i + 1, r, depth), pt(i + 1, r, 0), deep.clone().lerp(snow, Math.max(0, high - 0.7) * 1.5))
      // The outer crown carries a snow crust.
      ctx.lit.quad(pt(i, R, 0), pt(i + 1, R, 0), pt(i + 1, R, depth), pt(i, R, depth), snow)
      ctx.lit.quad(pt(i, r, depth), pt(i, R, depth), pt(i + 1, R, depth), pt(i + 1, r, depth), tint)
    }
  },
  { r: 16, width: 1.6, depth: 3, color: 'ice' },
)

// A freshly groomed lane: faint corduroy rows marked by two bamboo wands.
defineProp(
  'boostPad',
  (ctx, p) => {
    const { x, d } = p
    const g = (u, v) => ctx.ground(x + u, d + v, 0.06)
    const lane = ctx.color('lane'),
      line = ctx.color('laneLine')
    for (let j = -4; j < 4; j++) {
      ctx.lit.quad(g(-3.1, j), g(3.1, j), g(3.1, j + 1), g(-3.1, j + 1), lane)
      // Fine groomer ribs running downhill.
      for (let u = -2.9; u < 3; u += 0.6)
        ctx.lit.quad(
          ctx.ground(x + u, d + j, 0.065),
          ctx.ground(x + u + 0.07, d + j, 0.065),
          ctx.ground(x + u + 0.07, d + j + 1, 0.065),
          ctx.ground(x + u, d + j + 1, 0.065),
          line,
        )
    }
    for (const side of [-1, 1]) {
      const px = x + side * 3.6,
        y = ctx.h(px, d + 4),
        pz = -(d + 4)
      ctx.lit.shape('cyl:5', { x: px, y: y - 0.1, z: pz, sx: 0.035, sy: 1.7, sz: 0.035 }, ctx.color('pole'))
      ctx.glow.tri([px, y + 1.58, pz], [px, y + 1.2, pz], [px - side * 0.4, y + 1.39, pz], ctx.color(p.color))
    }
  },
  { color: 'sage' },
)

// A shaped snow kicker. d is the lip. Spruce boughs line the lip and two
// wands with red pennants mark the take-off.
defineProp(
  'jumpRamp',
  (ctx, p) => {
    const { d: lip, half } = p
    const packed = ctx.color('lane')
    // Give path ([d, x] knots) to put a kicker on a branch lane.
    const line = (s) => (p.path ? pathX(p.path, s) : ctx.mid(s))
    for (let d = Math.ceil(ctx.from); d < ctx.to; d++)
      if ((lip - d) % 4 === 1) {
        const m0 = line(d),
          m1 = line(d + 1),
          w = half * 0.6
        ctx.lit.quad(
          ctx.ground(m0 - w, d, 0.05),
          ctx.ground(m0 + w, d, 0.05),
          ctx.ground(m1 + w, d + 1, 0.05),
          ctx.ground(m1 - w, d + 1, 0.05),
          packed,
        )
      }
    if (lip >= ctx.chunkStart && lip < ctx.chunkEnd) {
      const m = line(lip),
        w = half * 0.6
      const tones = ctx.color('pine')
      for (let i = -w; i <= w; i += 0.9) {
        const bx = m + i
        ctx.lit.shape(
          'cone:5',
          { x: bx, y: ctx.h(bx, lip) + 0.05, z: -lip, sx: 0.2, sy: 0.9, sz: 0.2, rx: Math.PI / 2 - 0.2, ry: ctx.rand() * 0.6 - 0.3 },
          tones[Math.floor(ctx.rand() * tones.length)],
        )
      }
      for (const side of [-1, 1]) {
        const fx = m + side * (w + 0.8),
          y = ctx.h(fx, lip)
        ctx.lit.shape('cyl:5', { x: fx, y, z: -lip, sx: 0.04, sy: 2.6, sz: 0.04 }, ctx.color('pole'))
        ctx.glow.tri([fx, y + 2.5, -lip], [fx, y + 1.9, -lip], [fx - side * 0.7, y + 2.2, -lip], ctx.color('red'))
      }
    }
  },
  { length: 16, half: 14 },
  (p) => [p.d - p.length, p.d],
)

// A rustic post-and-rope fence that follows the course centre line.
// Give path ([d, x] knots) to follow another line, such as a branch lane.
// offset may also be knots, for lanes that change width.
defineProp(
  'trackBarrier',
  (ctx, p) => {
    const spacing = p.spacing
    for (const side of p.sides) {
      const post = (d) => {
        const x = (p.path ? pathX(p.path, d) : ctx.mid(d)) + side * (pathX(p.offset, d) + 0.6)
        return [x, ctx.h(x, d), -d]
      }
      for (let d = Math.ceil(ctx.from / spacing) * spacing; d < ctx.to; d += spacing) {
        const a = post(d),
          b = post(d + spacing)
        ctx.lit.shape('cyl:6', { x: a[0], y: a[1] - 0.2, z: a[2], sx: 0.07, sy: 1.25, sz: 0.07, rz: (ctx.rand() - 0.5) * 0.08 }, ctx.color('wood'))
        ctx.lit.shape('ball:6', { x: a[0], y: a[1] + 1.06, z: a[2], sx: 0.11, sy: 0.07, sz: 0.11 }, ctx.color('pineSnow'))
        rope(ctx.lit, [a[0], a[1] + 0.95, a[2]], [b[0], b[1] + 0.95, b[2]], 0.22, ctx.color('rope'))
      }
    }
  },
  { offset: 14, spacing: 6, sides: [-1, 1] },
)

// A small wooden trail sign. dir = 1 points right, -1 points left.
defineProp(
  'chevronSign',
  (ctx, p) => {
    const { x, d, dir } = p,
      sy = ctx.h(x, d) + 1.55,
      z = -d
    const pt = (u, v, w = 0) => [x + u * 0.9, sy + v, z + w]
    ctx.lit.shape('cyl:6', { x, y: sy - 1.7, z: z - 0.05, sx: 0.08, sy: 2.0, sz: 0.08 }, ctx.color('woodDark'))
    ctx.lit.quad(pt(-1, -0.42), pt(1, -0.42), pt(1, 0.42), pt(-1, 0.42), ctx.color('wood'))
    ctx.lit.quad(pt(-1.05, 0.42), pt(1.05, 0.42), pt(1.05, 0.56, -0.02), pt(-1.05, 0.56, -0.02), ctx.color('pineSnow'))
    // One carved arrow pointing into the turn.
    const cream = ctx.color(p.color)
    ctx.lit.quad(pt(-0.6 * dir, -0.08, 0.04), pt(0.2 * dir, -0.08, 0.04), pt(0.2 * dir, 0.08, 0.04), pt(-0.6 * dir, 0.08, 0.04), cream)
    ctx.lit.tri(pt(0.2 * dir, -0.27, 0.04), pt(0.2 * dir, 0.27, 0.04), pt(0.65 * dir, 0, 0.04), cream)
  },
  { dir: 1, color: 'cream' },
)

// A glazed ice serac, for frozen landmarks.
defineProp(
  'crystal',
  (ctx, p) => {
    const { x, d, size } = p,
      y = ctx.h(x, d) - 1,
      z = -d
    const base = new THREE.Color(ctx.color(p.color)),
      light = new THREE.Color(ctx.color('pineSnow'))
    const twist = ctx.rand() * TAU
    const point = (n, f, r) => {
      const a = (n * Math.PI) / 3 + twist
      return [x + Math.cos(a) * r, y + size * f, z + Math.sin(a) * r]
    }
    const w = p.width
    for (let j = 0; j < 6; j++) {
      const tint = base.clone().multiplyScalar(0.86 + 0.04 * j)
      ctx.lit.quad(point(j, 0, w), point(j + 1, 0, w), point(j + 1, 0.6, w * 0.7), point(j, 0.6, w * 0.7), tint)
      ctx.lit.quad(point(j, 0.6, w * 0.7), point(j + 1, 0.6, w * 0.7), point(j + 1, 1, 0.3), point(j, 1, 0.3), tint.clone().lerp(light, 0.6))
    }
    ctx.blob(x - size * 0.2, d - size * 0.15, w * 1.2, size * 0.3)
  },
  { size: 6, width: 2.4, color: 'ice' },
)

// A timber start frame with a hanging board.
defineProp(
  'startGate',
  (ctx, p) => {
    const { x, d, half } = p,
      y = ctx.h(x, d),
      z = -d
    const wood = ctx.color('wood'),
      snow = ctx.color('pineSnow'),
      line = ctx.color('rope')
    for (const side of [-1, 1]) {
      const px = x + side * half
      log(ctx.lit, [px, y - 0.3, z], [px, y + 4.2, z], 0.2, wood)
      log(ctx.lit, [px, y + 2.6, z], [px - side * 1.3, y + 4.0, z], 0.1, ctx.color('woodDark'))
      ctx.lit.shape('ball:8', { x: px, y: y - 0.1, z, sx: 0.8, sy: 0.35, sz: 0.8 }, snow)
    }
    log(ctx.lit, [x - half - 0.6, y + 4, z], [x + half + 0.6, y + 4, z], 0.22, wood)
    ctx.lit.shape('box', { x, y: y + 4.18, z, sx: half * 2 + 1, sy: 0.16, sz: 0.5 }, snow)
    for (const side of [-1, 1]) log(ctx.lit, [x + side * 1.6, y + 3.8, z], [x + side * 1.6, y + 3.0, z], 0.02, line)
    ctx.lit.shape('box', { x, y: y + 2.6, z, sx: 3.8, sy: 0.8, sz: 0.08 }, ctx.color('cream'))
    ctx.lit.shape('box', { x, y: y + 2.93, z: z + 0.045, sx: 3.8, sy: 0.12, sz: 0.02 }, ctx.color(p.color))
    log(ctx.lit, [x - half, y + 0.7, z], [x + half, y + 0.7, z], 0.035, line)
  },
  { half: 6, color: 'red' },
)

// A timber finish arch with a cloth banner and bunting.
defineProp(
  'finishArch',
  (ctx, p) => {
    const { x, d, half } = p,
      y = ctx.h(x, d),
      z = -d
    const wood = ctx.color('wood'),
      snow = ctx.color('pineSnow'),
      accent = ctx.color(p.color)
    for (const side of [-1, 1]) {
      const px = x + side * half
      log(ctx.lit, [px, y - 0.3, z], [px, y + 5.4, z], 0.24, wood)
      ctx.lit.shape('ball:8', { x: px, y: y - 0.1, z, sx: 0.9, sy: 0.4, sz: 0.9 }, snow)
    }
    log(ctx.lit, [x - half - 0.5, y + 5.1, z], [x + half + 0.5, y + 5.1, z], 0.26, wood)
    ctx.lit.shape('box', { x, y: y + 5.32, z, sx: half * 2 + 1, sy: 0.18, sz: 0.56 }, snow)
    for (const side of [-1, 1]) log(ctx.lit, [x + side * 4.3, y + 4.9, z], [x + side * 4.3, y + 4.3, z], 0.02, ctx.color('rope'))
    ctx.lit.shape('box', { x, y: y + 3.2, z, sx: 9, sy: 1.1, sz: 0.06 }, ctx.color('cream'))
    for (const v of [3.24, 4.18]) ctx.lit.shape('box', { x, y: y + v, z: z + 0.04, sx: 9, sy: 0.1, sz: 0.02 }, accent)
    const flags = ctx.color('bunting')
    let k = 0
    for (const side of [-1, 1])
      rope(ctx.lit, [x + side * half, y + 4.9, z], [x + side * 5, y + 4.6, z], 0.5, ctx.color('rope'), (a, b) =>
        pennant(ctx.lit, a, (b[0] - a[0]) * 0.6, flags[k++ % flags.length]),
      )
    for (let i = -half; i < half; i += 1.4)
      ctx.lit.quad(ctx.ground(x + i, d - 0.12, 0.05), ctx.ground(x + i + 0.8, d - 0.12, 0.05), ctx.ground(x + i + 0.8, d + 0.12, 0.05), ctx.ground(x + i, d + 0.12, 0.05), accent)
  },
  { half: 18, color: 'red' },
)

// A roller crest, marked by a soft dotted dye line and two pennant wands.
defineProp(
  'crestLine',
  (ctx, p) => {
    const { d, half } = p,
      col = ctx.color(p.color)
    for (let i = -half; i < half; i += 1.5) {
      const x = ctx.mid(d) + i
      ctx.lit.quad(ctx.ground(x, d - 0.25, 0.06), ctx.ground(x + 0.7, d - 0.25, 0.06), ctx.ground(x + 0.7, d + 0.25, 0.06), ctx.ground(x, d + 0.25, 0.06), col)
    }
    for (const side of [-1, 1]) {
      const fx = ctx.mid(d) + side * (half + 1.2),
        y = ctx.h(fx, d)
      ctx.lit.shape('cyl:5', { x: fx, y: y - 0.1, z: -d, sx: 0.04, sy: 2.3, sz: 0.04 }, ctx.color('pole'))
      ctx.glow.tri([fx, y + 2.15, -d], [fx, y + 1.6, -d], [fx - side * 0.7, y + 1.88, -d], col)
    }
  },
  { half: 17, color: 'sage' },
)

// A larch: a slim deciduous conifer whose needles turn gold before they fall.
// Sparse, feathery tiers over a tall trunk read differently from the spruce.
defineProp(
  'larch',
  (ctx, p) => {
    const { x, d, h: size } = p
    const y = (p.y ?? ctx.h(x, d)) - 0.15,
      z = -d
    const tones = ctx.color('larch')
    const tone = new THREE.Color(tones[Math.floor(ctx.rand() * tones.length)])
    const dark = tone.clone().multiplyScalar(0.55)
    const spin = ctx.rand() * TAU
    ctx.lit.shape('cyl:6', { x, y, z, sx: 0.05 * size, sy: 0.9 * size, sz: 0.05 * size }, ctx.color('bark'))
    const tiers = 6
    for (let k = 0; k < tiers; k++) {
      const t = k / tiers
      const radius = size * (0.24 - t * 0.17) * (0.85 + ctx.rand() * 0.3)
      const pose = { x, y: y + size * (0.2 + t * 0.66), z, sx: radius, sy: size * 0.2, sz: radius, ry: spin + k * 1.1 }
      ctx.lit.shape('cone:7', pose, tone, (v, c) => c.lerp(dark, (1 - v.y) * 0.6))
    }
    ctx.lit.shape('ball:6', { x, y: y + size * 0.02, z, sx: size * 0.1, sy: size * 0.04, sz: size * 0.1 }, ctx.color('pineSnow'))
    if (p.y == null) ctx.blob(x - size * 0.2, d - size * 0.16, size * 0.12, size * 0.36)
  },
  { h: 9 },
)

// A cairn: flat stones stacked knee high. Old hands leave them at hidden lines.
defineProp(
  'cairn',
  (ctx, p) => {
    const { x, d, s } = p,
      z = -d
    let y = ctx.h(x, d)
    const stone = new THREE.Color(ctx.color('rock'))
    for (let k = 0; k < 5; k++) {
      const r = s * (0.42 - k * 0.06),
        tall = s * (0.2 - k * 0.015)
      ctx.lit.shape('rock', { x: x + (ctx.rand() - 0.5) * 0.08, y: y + tall * 0.5, z, sx: r, sy: tall * 0.6, sz: r * 0.9, ry: ctx.rand() * TAU }, stone.clone().multiplyScalar(0.85 + ctx.rand() * 0.3))
      y += tall * 0.9
    }
    ctx.lit.shape('ball:6', { x, y: y - 0.02, z, sx: s * 0.13, sy: s * 0.06, sz: s * 0.12 }, ctx.color('pineSnow'))
    ctx.blob(x - s * 0.3, d - s * 0.3, s * 0.5, s * 0.7)
  },
  { s: 1.4 },
)

// A snow bridge spanning a crevasse: a crusted slab with icy, sagging sides
// that drop into the blue of the pit. The rider skis the terrain on top.
defineProp(
  'snowBridge',
  (ctx, p) => {
    const { x, d, half, length, depth } = p
    const ice = new THREE.Color(ctx.color('ice')),
      deep = ice.clone().multiplyScalar(0.7),
      snow = new THREE.Color(ctx.color('pineSnow'))
    const steps = Math.max(2, Math.round(length / 2))
    for (const side of [-1, 1]) {
      const u = x + side * (half + 0.15)
      for (let k = 0; k < steps; k++) {
        const d0 = d + (length * k) / steps,
          d1 = d + (length * (k + 1)) / steps
        const top0 = ctx.h(u - side * 0.3, d0) + 0.12,
          top1 = ctx.h(u - side * 0.3, d1) + 0.12
        const sag0 = depth * (0.55 + 0.25 * Math.sin((Math.PI * k) / steps)),
          sag1 = depth * (0.55 + 0.25 * Math.sin((Math.PI * (k + 1)) / steps))
        // The crust: a lip of snow that overhangs the face.
        ctx.lit.quad([u - side * 0.5, top0, -d0], [u - side * 0.5, top1, -d1], [u + side * 0.25, top1 - 0.25, -d1], [u + side * 0.25, top0 - 0.25, -d0], snow)
        ctx.lit.quad([u + side * 0.25, top0 - 0.25, -d0], [u + side * 0.25, top1 - 0.25, -d1], [u, top1 - sag1, -d1], [u, top0 - sag0, -d0], side < 0 ? ice : deep)
      }
    }
  },
  { half: 2, length: 20, depth: 6 },
)

// A serac: a toppled tower of glacier ice beside a crevasse.
defineProp(
  'serac',
  (ctx, p) => {
    const { x, d, s } = p,
      z = -d,
      y = ctx.h(x, d)
    const ice = new THREE.Color(ctx.color('ice')),
      snow = new THREE.Color(ctx.color('pineSnow'))
    const parts = p.solo ? 1 : 2 + Math.floor(ctx.rand() * 2)
    for (let k = 0; k < parts; k++) {
      const w = s * (k ? 0.55 + ctx.rand() * 0.3 : 1),
        tall = s * (k ? 1 + ctx.rand() : 2.2)
      ctx.lit.shape(
        'box',
        { x: x + (k ? (ctx.rand() - 0.5) * s * 2 : 0), y: y - 0.3, z: z + (k ? (ctx.rand() - 0.5) * s * 1.6 : 0), sx: w, sy: tall, sz: w * 0.8, ry: ctx.rand() * TAU, rz: (ctx.rand() - 0.5) * 0.3, rx: (ctx.rand() - 0.5) * 0.2 },
        ice.clone().multiplyScalar(0.92 + ctx.rand() * 0.14),
        (v, c) => {
          if (v.y > 0.92) c.lerp(snow, 0.95)
        },
      )
    }
    ctx.blob(x - s * 0.8, d - s * 0.6, s * 1.6, s * 2)
  },
  { s: 2 },
)

// A frozen waterfall: blue ice columns pouring down a granite step, with a
// snow cornice on top. It stands on the ground, so place it off the piste.
defineProp(
  'iceFall',
  (ctx, p) => {
    const { x, d, width, tall } = p,
      z = -d
    const y = Math.min(ctx.h(x - width / 2, d), ctx.h(x + width / 2, d), ctx.h(x, d)) - 0.3
    const ice = new THREE.Color(ctx.color('ice')),
      white = new THREE.Color(ctx.color('pineSnow'))
    // The rock step behind the ice.
    ctx.lit.shape('rock', { x, y: y + tall * 0.45, z: z - 1.6, sx: width * 0.62, sy: tall * 0.62, sz: 2, ry: (ctx.rand() - 0.5) * 0.4 }, ctx.color('rock'))
    const n = Math.round(width * 1.8)
    for (let k = 0; k < n; k++) {
      const u = x + (k / (n - 1) - 0.5) * width * 0.9,
        h = tall * (0.7 + ctx.rand() * 0.35),
        r = 0.22 + ctx.rand() * 0.3
      ctx.lit.shape('cyl:6', { x: u, y, z: z - 0.3 + ctx.rand() * 0.5, sx: r, sy: h, sz: r * 0.8 }, ice.clone().multiplyScalar(0.9 + ctx.rand() * 0.18), (v, c) => c.lerp(white, v.y * 0.45))
      // Icicle tips hang from the lip.
      ctx.lit.shape('cone:5', { x: u + 0.2, y: y + h * 0.55, z: z + 0.15, sx: r * 0.7, sy: h * 0.4, sz: r * 0.6, rx: Math.PI }, ice)
    }
    ctx.lit.shape('ball:8', { x, y: y + tall * 0.98, z: z - 1, sx: width * 0.6, sy: 0.7, sz: 1.8 }, white)
    ctx.blob(x - width * 0.4, d - 1, width * 0.9, 2.4)
  },
  { width: 6, tall: 6 },
)

// An avalanche fence: a row of timber snow rakes on the slope above the run.
defineProp(
  'avalancheFence',
  (ctx, p) => {
    const { x, d, length, ry } = p
    const wood = ctx.color('wood'),
      dark = ctx.color('woodDark')
    const c = Math.cos(ry),
      sn = Math.sin(ry)
    const n = Math.max(2, Math.round(length / 1.6))
    for (let k = 0; k <= n; k++) {
      const t = k / n - 0.5
      const px = x + t * length * c,
        pd = d + t * length * sn
      const y = ctx.h(px, pd)
      // Upright post and a leaning strut behind it.
      log(ctx.lit, [px, y - 0.2, -pd], [px, y + 2.6, -pd - 0.6], 0.07, dark)
      log(ctx.lit, [px, y - 0.2, -pd + 1.4], [px, y + 1.7, -pd - 0.3], 0.05, wood)
    }
    // Horizontal boards between the posts, with snow on the top board.
    for (let row = 0; row < 4; row++) {
      for (let k = 0; k < n; k++) {
        const t0 = k / n - 0.5,
          t1 = (k + 1) / n - 0.5
        const a = [x + t0 * length * c, 0, d + t0 * length * sn],
          b = [x + t1 * length * c, 0, d + t1 * length * sn]
        const lift = 0.5 + row * 0.6
        log(ctx.lit, [a[0], ctx.h(a[0], a[2]) + lift, -a[2] - 0.1 - row * 0.13], [b[0], ctx.h(b[0], b[2]) + lift, -b[2] - 0.1 - row * 0.13], 0.08, row % 2 ? wood : dark)
        if (row === 3) log(ctx.lit, [a[0], ctx.h(a[0], a[2]) + lift + 0.12, -a[2] - 0.5], [b[0], ctx.h(b[0], b[2]) + lift + 0.12, -b[2] - 0.5], 0.1, ctx.color('pineSnow'))
      }
    }
  },
  { length: 10, ry: 0 },
)
