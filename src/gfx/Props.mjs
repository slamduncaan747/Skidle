// The prop catalog. Each builder draws one placement into a chunk context.
// A placement is plain data: { prop, d, x | offset, ...params }, where d is the
// downhill distance in metres and x is the lateral position (positive right).
// Ranged props such as barriers use { from, to } instead of d and are called
// once per chunk with ctx.from and ctx.to clipped to that chunk.
//
// ctx: { h(x, d), mid(d), lit, glow, shade, color(name), rand(), blob(...),
//        ground(x, d, lift), from, to }
// lit and glow are MeshBuilders: lit is shaded by the sun, glow ignores light.

import { pathX } from './Path.mjs'

export const props = {}

// Register a builder. A level designer can list props.* to offer a palette.
// extent(placement) returns [from, to] for props that span several metres.
export function defineProp(name, build, defaults = {}, extent) {
  props[name] = { build, defaults, extent }
}

const TAU = Math.PI * 2

defineProp(
  'pine',
  (ctx, p) => {
    const { x, d, h: size } = p
    const y = ctx.h(x, d) - 0.15,
      z = -d
    const tones = ctx.color('pine')
    const tone = new THREE.Color(tones[Math.floor(ctx.rand() * tones.length)])
    const dark = tone.clone().multiplyScalar(0.62)
    const spin = ctx.rand() * TAU,
      lean = (ctx.rand() - 0.5) * 0.06
    ctx.lit.shape(
      'cyl:6',
      { x, y, z, sx: 0.055 * size, sy: 0.3 * size, sz: 0.055 * size },
      ctx.color('bark'),
    )
    const tiers = p.tiers
    for (let k = 0; k < tiers; k++) {
      const t = k / tiers
      const radius = size * (0.31 - t * 0.21) * (0.92 + ctx.rand() * 0.16)
      const tall = size * (0.44 - t * 0.12),
        base = y + size * (0.13 + t * 0.66)
      const pose = { x, y: base, z, sx: radius, sy: tall, sz: radius, ry: spin + k, rz: lean }
      ctx.lit.shape('cone:8', pose, tone, (v, c) => c.lerp(dark, (1 - v.y) * 0.7))
      if (p.snow > 0) {
        const f = 0.42 + p.snow * 0.18
        ctx.lit.shape(
          'cone:6',
          {
            ...pose,
            y: base + tall * (1 - f) + 0.02 * size,
            sx: radius * f * 1.1,
            sy: tall * f,
            sz: radius * f * 1.1,
            ry: spin + k * 2.1,
          },
          ctx.color('pineSnow'),
        )
      }
    }
    ctx.blob(x - size * 0.26, d - size * 0.2, size * 0.16, size * 0.42)
  },
  { h: 8, tiers: 4, snow: 1 },
)

defineProp(
  'rock',
  (ctx, p) => {
    const { x, d, s } = p,
      y = ctx.h(x, d)
    const stone = ctx.color('rock'),
      snow = new THREE.Color(ctx.color('pineSnow'))
    // A small cluster of boulders, dusted with snow on their upper faces.
    const parts = 1 + Math.floor(ctx.rand() * 3)
    for (let k = 0; k < parts; k++) {
      const r = s * (k ? 0.45 + ctx.rand() * 0.3 : 1)
      const ox = k ? (ctx.rand() - 0.5) * s * 2.2 : 0,
        od = k ? (ctx.rand() - 0.5) * s * 1.6 : 0
      ctx.lit.shape(
        'rock',
        { x: x + ox, y: ctx.h(x + ox, d + od) + r * 0.25, z: -d - od, sx: r * 1.15, sy: r * 0.85, sz: r, ry: ctx.rand() * TAU, rx: (ctx.rand() - 0.5) * 0.5 },
        stone,
        (v, c) => {
          if (v.y > 0.35) c.lerp(snow, 0.85)
        },
      )
    }
    ctx.blob(x - s * 0.5, d - s * 0.3, s * 1.1, s * 1.5)
  },
  { s: 1.2 },
)

defineProp(
  'pistePole',
  (ctx, p) => {
    const { x, d } = p,
      y = ctx.h(x, d),
      z = -d
    ctx.lit.shape('cyl:6', { x, y, z, sx: 0.05, sy: 1.95, sz: 0.05 }, ctx.color('pole'))
    ctx.lit.shape('cyl:6', { x, y: y + 1.4, z, sx: 0.075, sy: 0.5, sz: 0.075 }, ctx.color(p.color))
  },
  { color: 'orange' },
)

defineProp(
  'slalomGate',
  (ctx, p) => {
    const { x, d } = p,
      z = -d
    const dir = p.side === 'LEFT' ? 1 : -1
    const col = ctx.color(p.color),
      white = ctx.color('white')
    const outer = x + dir * 2.3
    for (const px of [x, outer]) {
      const y = ctx.h(px, d)
      ctx.lit.shape('cyl:8', { x: px, y: y - 0.2, z, sx: 0.06, sy: 3.45, sz: 0.06 }, col)
      ctx.lit.shape('cyl:8', { x: px, y: y + 3.25, z, sx: 0.065, sy: 0.18, sz: 0.065 }, white)
      ctx.lit.shape('cyl:8', { x: px, y: y - 0.05, z, sx: 0.32, sy: 0.12, sz: 0.32 }, ctx.color('pineSnow'))
    }
    const y = Math.max(ctx.h(x, d), ctx.h(outer, d))
    const cx = (x + outer) / 2
    ctx.glow.shape('box', { x: cx, y: y + 1.85, z, sx: 2.3, sy: 1.15, sz: 0.06 }, col)
    ctx.glow.shape('box', { x: cx, y: y + 3, z, sx: 2.3, sy: 0.2, sz: 0.06 }, white)
    ctx.blob(cx - 0.8, d - 0.4, 1.4, 0.35, 0)
  },
  { side: 'LEFT', color: 'red' },
)

defineProp(
  'ringArch',
  (ctx, p) => {
    const { x, d, r } = p,
      y = ctx.h(x, d) - 0.05,
      z = -d
    const gold = new THREE.Color(ctx.color(p.color)),
      band = new THREE.Color(ctx.color('cream')),
      deep = new THREE.Color(ctx.color('goldDeep'))
    // Unlit so the race line reads at any distance; shade by hand instead.
    ctx.glow.shape(
      'torus:0.11:36',
      { x, y, z, s: r + 0.3, sy: (r + 0.3) * 1.22 },
      gold,
      (v, c) => {
        const seg = Math.floor((Math.atan2(v.y, v.x) / Math.PI) * 15)
        if (seg % 3 === 1) c.copy(band)
        else c.lerp(deep, Math.max(0, -v.z * 6) + (v.y < 0.3 ? 0.25 : 0))
      },
    )
    ctx.glow.shape(
      'torus:0.06:36',
      { x, y, z: z - 0.45, s: r + 0.3, sy: (r + 0.3) * 1.22 },
      deep,
    )
    for (const side of [-1, 1]) {
      const fx = x + side * (r + 0.3)
      ctx.lit.shape('box', { x: fx, y: ctx.h(fx, d) - 0.2, z: z - 0.2, sx: 0.9, sy: 0.55, sz: 1 }, ctx.color('ink'))
    }
  },
  { r: 4.5, color: 'gold' },
)

defineProp(
  'tunnelArch',
  (ctx, p) => {
    const { x, d, r, width, depth } = p,
      y = ctx.h(x, d),
      z = -d,
      segs = 14
    const face = ctx.color(p.color),
      inner = ctx.color('ink')
    const pt = (i, radius, back) => {
      const a = (Math.PI * i) / segs
      return [x + radius * Math.cos(a), y - 0.6 + radius * Math.sin(a) * 1.05, z - back]
    }
    for (let i = 0; i < segs; i++) {
      const R = r + width
      ctx.lit.quad(pt(i, r, 0), pt(i + 1, r, 0), pt(i + 1, R, 0), pt(i, R, 0), face)
      ctx.lit.quad(pt(i, r, 0), pt(i, r, depth), pt(i + 1, r, depth), pt(i + 1, r, 0), inner)
      ctx.lit.quad(pt(i, R, 0), pt(i + 1, R, 0), pt(i + 1, R, depth), pt(i, R, depth), face)
      ctx.lit.quad(pt(i, r, depth), pt(i, R, depth), pt(i + 1, R, depth), pt(i + 1, r, depth), inner)
    }
  },
  { r: 16, width: 1.35, depth: 4, color: 'teal' },
)

defineProp(
  'boostPad',
  (ctx, p) => {
    const { x, d } = p
    const g = (u, v, lift = 0.09) => ctx.ground(x + u, d + v, lift)
    const edge = ctx.color('teal'),
      fill = ctx.color('violet')
    for (let j = -4; j < 4; j++)
      for (let i = -3; i < 3; i++)
        ctx.glow.quad(
          g(i * 1.1, j),
          g((i + 1) * 1.1, j),
          g((i + 1) * 1.1, j + 1),
          g(i * 1.1, j + 1),
          j === -4 || j === 3 ? edge : fill,
        )
    for (const v of [-2.4, -0.2, 2])
      for (const side of [-1, 1])
        ctx.glow.quad(
          g(side * 2.8, v - 1, 0.14),
          g(0, v + 0.35, 0.14),
          g(0, v + 1.26, 0.14),
          g(side * 2.8, v, 0.14),
          edge,
        )
  },
  {},
)

// Paint for a kicker. d is the lip; the paint covers the run-up.
defineProp(
  'jumpRamp',
  (ctx, p) => {
    const { d: lip, length, half } = p
    const a = ctx.color(p.paint),
      b = ctx.color(p.line)
    for (let d = Math.ceil(ctx.from); d < ctx.to; d++)
      for (let i = -half; i < half; i++) {
        const line = (s) => (p.path ? pathX(p.path, s) : ctx.mid(s))
        const m0 = line(d),
          m1 = line(d + 1)
        ctx.lit.quad(
          ctx.ground(m0 + i, d, 0.1),
          ctx.ground(m0 + i + 1, d, 0.1),
          ctx.ground(m1 + i + 1, d + 1, 0.1),
          ctx.ground(m1 + i, d + 1, 0.1),
          (d + Math.abs(i)) % 5 === 0 ? b : a,
        )
      }
    if (lip >= ctx.chunkStart && lip < ctx.chunkEnd)
      for (const side of [-1, 1]) {
        const fx = (p.path ? pathX(p.path, lip) : ctx.mid(lip)) + side * (half + 0.6),
          y = ctx.h(fx, lip)
        ctx.lit.shape('cyl:6', { x: fx, y, z: -lip, sx: 0.07, sy: 3.2, sz: 0.07 }, ctx.color('ink'))
        ctx.glow.tri([fx, y + 3.1, -lip], [fx, y + 2.1, -lip], [fx - side * 1.4, y + 2.6, -lip], a)
      }
  },
  { length: 16, half: 14, paint: 'coral', line: 'cream' },
  (p) => [p.d - p.length, p.d],
)

// A low wall that follows the course centre line between from and to.
// Give path ([d, x] knots) to follow another line, such as a branch lane.
// offset may also be knots, for lanes that change width.
defineProp(
  'trackBarrier',
  (ctx, p) => {
    const colors = p.colors.map(ctx.color)
    const edge = (s, side) => (p.path ? pathX(p.path, s) : ctx.mid(s)) + side * pathX(p.offset, s)
    for (let d = Math.ceil(ctx.from); d < ctx.to; d++)
      for (const side of p.sides) {
        const x = edge(d, side),
          b = edge(d + 1, side)
        const out = side * p.width
        const col = colors[Math.floor(d / p.stripe) % colors.length]
        ctx.glow.quad(
          ctx.ground(x, d),
          ctx.ground(b, d + 1),
          ctx.ground(b + out, d + 1),
          ctx.ground(x + out, d),
          col,
        )
        const accent = p.accent && d > p.accent.from && d < p.accent.to
        ctx.lit.quad(
          ctx.ground(x + out, d),
          ctx.ground(b + out, d + 1),
          ctx.ground(b + out, d + 1, p.height),
          ctx.ground(x + out, d, p.height),
          ctx.color(accent ? p.accent.color : p.wall),
        )
      }
  },
  { offset: 14, width: 1.35, height: 1, stripe: 4, sides: [-1, 1], colors: ['coral', 'cream'], wall: 'ink' },
)

// A turn arrow. dir = 1 points right, -1 points left.
defineProp(
  'chevronSign',
  (ctx, p) => {
    const { x, d, dir } = p,
      sy = ctx.h(x, d) + 2.4,
      z = -d
    const pt = (u, v, w = 0) => [x + u * dir, sy + v, z + u * 0.48 + w]
    ctx.lit.quad(pt(-1.65, -1.35), pt(1.65, -1.35), pt(1.65, 1.35), pt(-1.65, 1.35), ctx.color('ink'))
    for (const leg of [-1, 1])
      ctx.lit.shape('cyl:6', { x: x + leg * dir * 1.2, y: sy - 2.6, z: z + leg * 0.58, sx: 0.08, sy: 1.4, sz: 0.08 }, ctx.color('ink'))
    const gold = ctx.color(p.color)
    for (const off of [-0.55, 0.45])
      for (const k of [-1, 1])
        ctx.glow.quad(
          pt(off - 0.5, k * 1.05, 0.09),
          pt(off + 0.25, 0, 0.09),
          pt(off + 0.75, 0, 0.09),
          pt(off, k * 1.05, 0.09),
          gold,
        )
  },
  { dir: 1, color: 'gold' },
)

defineProp(
  'crystal',
  (ctx, p) => {
    const { x, d, size } = p,
      y = ctx.h(x, d) - 1,
      z = -d
    const base = new THREE.Color(ctx.color(p.color)),
      light = new THREE.Color(0xffffff)
    const twist = ctx.rand() * TAU
    const point = (n, f, r) => {
      const a = (n * Math.PI) / 3 + twist
      return [x + Math.cos(a) * r, y + size * f, z + Math.sin(a) * r]
    }
    const w = p.width
    for (let j = 0; j < 6; j++) {
      const tint = base.clone().multiplyScalar(0.7 + 0.06 * j)
      ctx.lit.quad(point(j, 0, w), point(j + 1, 0, w), point(j + 1, 0.66, w * 0.76), point(j, 0.66, w * 0.76), tint)
      ctx.lit.quad(
        point(j, 0.66, w * 0.76),
        point(j + 1, 0.66, w * 0.76),
        point(j + 1, 1, 0.1),
        point(j, 1, 0.1),
        tint.clone().lerp(light, 0.4),
      )
      // Bright rims on the vertical edges make the facets read as glassy.
      const rim = base.clone().lerp(light, 0.55),
        e = 0.05
      ctx.glow.quad(point(j - e, 0, w * 1.01), point(j + e, 0, w * 1.01), point(j + e, 0.66, w * 0.77), point(j - e, 0.66, w * 0.77), rim)
      ctx.glow.quad(point(j - e, 0.66, w * 0.77), point(j + e, 0.66, w * 0.77), point(j, 1, 0.11), point(j, 1, 0.11), rim)
    }
    ctx.blob(x - size * 0.2, d - size * 0.15, w * 1.2, size * 0.3)
  },
  { size: 10, width: 3.7, color: 'violet' },
)

defineProp(
  'startGate',
  (ctx, p) => {
    const { x, d, half } = p,
      y = ctx.h(x, d),
      z = -d
    const accent = ctx.color(p.color),
      frame = ctx.color('navy')
    for (const side of [-1, 1]) {
      const px = x + side * half
      ctx.lit.shape('box', { x: px, y: y - 0.3, z, sx: 0.45, sy: 4.8, sz: 0.45 }, frame)
      ctx.glow.shape('box', { x: px, y: y - 0.2, z, sx: 0.7, sy: 2.4, sz: 0.75 }, accent)
      for (let k = 0; k < 6; k++)
        ctx.glow.shape(
          'box',
          { x: px + side * 0.6, y: y + 1.7 + k * 0.43, z, sx: 1.1, sy: 0.43, sz: 0.12 },
          k % 2 ? ctx.color('white') : accent,
        )
    }
    ctx.lit.shape('box', { x, y: y + 4.2, z, sx: half * 2 + 0.6, sy: 0.9, sz: 0.4 }, frame)
    ctx.glow.shape('box', { x, y: y + 4.35, z: z + 0.22, sx: half * 2 - 0.6, sy: 0.5, sz: 0.05 }, accent)
    ctx.lit.shape('box', { x, y: y + 0.65, z, sx: half * 2, sy: 0.08, sz: 0.08 }, ctx.color('white'))
  },
  { half: 6, color: 'orange' },
)

defineProp(
  'finishArch',
  (ctx, p) => {
    const { x, d, half } = p,
      y = ctx.h(x, d),
      z = -d
    const frame = ctx.color('navy'),
      a = ctx.color(p.color),
      b = ctx.color('white')
    for (const side of [-1, 1]) {
      const px = x + side * half
      ctx.lit.shape('box', { x: px, y: y - 0.3, z, sx: 0.5, sy: 5.6, sz: 0.5 }, frame)
      ctx.lit.shape('box', { x: px, y: y - 0.2, z, sx: 0.8, sy: 2.6, sz: 0.8 }, a)
    }
    ctx.lit.shape('box', { x, y: y + 4.3, z, sx: half * 2 + 0.8, sy: 1.3, sz: 0.5 }, frame)
    for (let i = -half; i < half; i++)
      for (const row of [0, 1])
        ctx.glow.shape(
          'box',
          { x: x + i + 0.5, y: y + 4.4 + row * 0.55, z: z + 0.27, sx: 1, sy: 0.55, sz: 0.04 },
          (i + row) % 2 ? b : a,
        )
    for (let i = -half; i < half; i += 2)
      ctx.glow.quad(ctx.ground(x + i, d - 0.3), ctx.ground(x + i + 1, d - 0.3), ctx.ground(x + i + 1, d + 0.3), ctx.ground(x + i, d + 0.3), a)
  },
  { half: 18, color: 'orange' },
)

defineProp(
  'crestLine',
  (ctx, p) => {
    const { d, half } = p,
      col = ctx.color(p.color)
    for (let i = -half; i < half; i += 1.25) {
      const x = ctx.mid(d) + i
      ctx.glow.quad(ctx.ground(x, d - 0.45, 0.07), ctx.ground(x + 1, d - 0.45, 0.07), ctx.ground(x + 1, d + 0.45, 0.07), ctx.ground(x, d + 0.45, 0.07), col)
    }
    for (const side of [-1, 1]) {
      const fx = ctx.mid(d) + side * (half + 1.2),
        y = ctx.h(fx, d)
      ctx.lit.shape('cyl:6', { x: fx, y, z: -d, sx: 0.06, sy: 2.4, sz: 0.06 }, ctx.color('pole'))
      ctx.glow.tri([fx, y + 2.35, -d], [fx, y + 1.65, -d], [fx - side * 1.1, y + 2, -d], col)
    }
  },
  { half: 17, color: 'teal' },
)
