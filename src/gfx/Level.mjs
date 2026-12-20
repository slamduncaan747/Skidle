import { MeshBuilder } from './MeshBuilder.mjs'
import { props } from './Props.mjs'
import { randomStream } from './Random.mjs'
import { buildTerrain, snowMaterial } from './Terrain.mjs'
import { resolveTheme, themes } from './Themes.mjs'

// Build a level's scenery from its art description.
//
// art = {
//   theme: 'alpineDay' | { base, ...overrides },
//   terrain: { width, pisteHalf },
//   scatter: [{ prop, count | every, offset: [min, max], sides, from, to,
//               vary: { param: [min, max] }, set: { param: value }, seed }],
//   placements: [{ prop, d, x | offset, ...params } | { prop, from, to, ... }],
// }
//
// Scenery streams in chunks of art.chunk metres (80 by default). Each chunk is
// one terrain mesh plus at most three merged prop meshes. cull(distance, range)
// shows only the chunks near the rider.
export function buildLevel(scene, course, art) {
  const theme = resolveTheme(art.theme)
  const size = art.chunk ?? 80
  const materials = {
    snow: snowMaterial(theme.snow),
    lit: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    shade: new THREE.MeshBasicMaterial({
      color: theme.shadow.color,
      transparent: true,
      opacity: theme.shadow.opacity,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  }
  const mid = (d) => course.center?.(d) ?? 0
  const h = (x, d) => course.getTerrainHeight(x, -d)
  const [sx, , sz] = theme.light.sun.position
  const sunAngle = Math.atan2(sx, sz)
  const items = (art.placements || []).map((p) => resolvePlacement(p, mid))
  const chunks = []
  for (let start = -size / 2; start < course.length + size; start += size) {
    const end = start + size
    const group = new THREE.Group()
    const ctx = {
      course,
      art,
      theme,
      materials,
      mid,
      h,
      start,
      chunkStart: start,
      chunkEnd: end,
      lit: new MeshBuilder(),
      glow: new MeshBuilder(),
      shade: new MeshBuilder(),
      rand: randomStream(9001 + start * 7),
      color: (c) =>
        typeof c === 'string' ? theme.palette[c] ?? themes.alpineDay.palette[c] ?? c : c,
      ground: (x, d, lift = 0.085) => [x, h(x, d) + lift, -d],
      blob(x, d, rShort, rLong, angle = sunAngle) {
        const n = 10,
          c = ctx.ground(x, d, 0.12)
        let prev
        for (let k = 0; k <= n; k++) {
          const t = (k / n) * Math.PI * 2
          const u = Math.cos(t) * rShort,
            v = Math.sin(t) * rLong
          const px = u * Math.cos(angle) - v * Math.sin(angle),
            pd = u * Math.sin(angle) + v * Math.cos(angle)
          const point = ctx.ground(x + px, d + pd, 0.12)
          if (prev) ctx.shade.tri(c, prev, point, 0)
          prev = point
        }
      },
    }
    group.add(buildTerrain(ctx, size))
    const local = []
    ;(art.scatter || []).forEach((rule, i) =>
      local.push(...scatter(rule, i, start, end, course, mid)),
    )
    for (const item of [...items, ...local]) {
      const def = props[item.prop]
      if (!def) throw new Error('Unknown prop ' + item.prop)
      const p = { ...def.defaults, ...item }
      const [from, to] =
        p.from != null ? [p.from, p.to] : def.extent ? def.extent(p) : [p.d, p.d]
      if (to < start || from >= end || (from === to && from < start)) continue
      ctx.from = Math.max(from, start)
      ctx.to = Math.min(to, end)
      def.build(ctx, p)
    }
    for (const [key, mat] of [
      ['lit', materials.lit],
      ['glow', materials.glow],
      ['shade', materials.shade],
    ]) {
      const mesh = ctx[key].build(mat)
      if (mesh) group.add(mesh)
    }
    scene.add(group)
    chunks.push({ group, start })
  }
  return {
    theme,
    cull(distance, range) {
      for (const { start, group } of chunks)
        group.visible = start + size > distance - 14 && start < distance + range
    },
  }
}

function resolvePlacement(p, mid) {
  if (p.x != null || p.d == null) return p
  return { ...p, x: mid(p.d) + (p.offset || 0) }
}

// Expand one scatter rule into placements for the chunk [start, end).
function scatter(rule, index, start, end, course, mid) {
  const out = []
  const rand = randomStream((rule.seed ?? 77) * 131 + index * 977 + start * 13)
  const from = Math.max(start, rule.from ?? 0),
    to = Math.min(end, rule.to ?? course.length + 80)
  if (from >= to) return out
  const sides = rule.sides || [-1, 1]
  const [lo, hi] = rule.offset || [0, 0]
  const make = (d, side) => {
    const p = { prop: rule.prop, d, ...rule.set }
    for (const [k, [a, b]] of Object.entries(rule.vary || {}))
      p[k] = a + rand() * (b - a)
    p.x = mid(d) + side * (lo + rand() * (hi - lo))
    out.push(p)
  }
  if (rule.every) {
    const phase = rule.phase || 0
    for (
      let d = Math.ceil((from - phase) / rule.every) * rule.every + phase;
      d < to;
      d += rule.every
    )
      for (const side of sides) make(d, side)
  } else {
    for (let n = 0; n < rule.count; n++)
      for (const side of sides) {
        const d = start + rand() * (end - start)
        if (d >= from && d < to) make(d, side)
      }
  }
  return out
}
