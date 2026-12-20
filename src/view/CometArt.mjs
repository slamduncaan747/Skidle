// One opaque mesh per chunk, including the race furniture and track decals.
export function addCometArt(group, c, start) {
  const pos = [],
    rgb = [],
    indices = [],
    h = c.getTerrainHeight,
    mid = c.center
  const inChunk = (d) => d >= start && d < start + 80
  const gold = 0xffbc18,
    ink = 0x232450,
    coral = 0xff3158,
    teal = 0x00eacf,
    white = 0xfffcde
  function quad(a, b, u, v, color) {
    const k = pos.length / 3,
      col = new THREE.Color(color)
    for (const p of [a, b, u, v]) {
      pos.push(...p)
      rgb.push(col.r, col.g, col.b)
    }
    indices.push(k, k + 1, k + 2, k, k + 2, k + 3)
  }
  function ground(x, d, y = 0.085) {
    return [x, h(x, -d) + y, -d]
  }
  function arch(x, d, r, width, color, segments = 26, deep = 0.45) {
    const y = h(x, -d)
    function point(i, radius, back = 0) {
      const a = (Math.PI * i) / segments
      return [
        x + radius * Math.cos(a),
        y - 0.03 + radius * Math.sin(a) * 1.22,
        -d - back,
      ]
    }
    for (let i = 0; i < segments; i++) {
      const a = point(i, r),
        b = point(i + 1, r)
      quad(
        a,
        b,
        point(i + 1, r + width),
        point(i, r + width),
        color === gold && i % 5 === 0 ? white : color,
      )
      quad(
        a,
        b,
        point(i + 1, r, deep),
        point(i, r, deep),
        color === gold ? 0xe96014 : ink,
      )
    }
  }
  for (const g of c.gates)
    if (inChunk(-g.z)) {
      arch(g.x, -g.z, 4.5, 0.52, gold)
      if (g.alternate != null) arch(g.alternate, -g.z, 4.5, 0.52, gold)
    }
  for (const { x, d } of c.pads)
    if (inChunk(d)) {
      for (let j = -4; j < 4; j++)
        for (let i = -3; i < 3; i++)
          quad(
            ground(x + i * 1.1, d + j),
            ground(x + (i + 1) * 1.1, d + j),
            ground(x + (i + 1) * 1.1, d + j + 1),
            ground(x + i * 1.1, d + j + 1),
            j === -4 || j === 3 ? teal : 0x5924eb,
          )
      for (const j of [-2.4, -0.2, 2])
        for (const side of [-1, 1]) {
          const a = x + side * 2.8
          quad(
            ground(a, d + j - 1, 0.14),
            ground(x, d + j + 0.35, 0.14),
            ground(x, d + j + 1.26, 0.14),
            ground(a, d + j, 0.14),
            teal,
          )
        }
    }
  for (
    let d = Math.max(0, start);
    d < Math.min(start + 80, c.length + 1);
    d++
  ) {
    for (const side of [-1, 1]) {
      const x = mid(d) + side * 14,
        b = mid(d + 1) + side * 14
      const color = Math.floor(d / 4) % 2 ? white : coral
      quad(
        ground(x, d),
        ground(b, d + 1),
        ground(b + side * 1.35, d + 1),
        ground(x + side * 1.35, d),
        color,
      )
      quad(
        ground(x + side * 1.35, d),
        ground(b + side * 1.35, d + 1),
        ground(b + side * 1.35, d + 1, 1),
        ground(x + side * 1.35, d, 1),
        d > 575 && d < 768 ? teal : ink,
      )
      if (d % 12 === 0) {
        const turn = mid(d + 25) - mid(d)
        if (side * turn < -3) {
          const sx = x,
            sy = h(x, -d) + 2.4,
            dir = -side
          const pt = (u, v) => [sx + u * dir, sy + v, -d + u * 0.48]
          quad(
            pt(-1.65, -1.35),
            pt(1.65, -1.35),
            pt(1.65, 1.35),
            pt(-1.65, 1.35),
            ink,
          )
          for (const k of [-1, 1])
            quad(
              pt(-1, k * 1.1).map((n, i) => (i === 2 ? n + 0.09 : n)),
              [sx, sy, -d + 0.09],
              [sx + dir * 1.16, sy, -d + 0.65],
              [sx + dir * 0.16, sy + k * 1.1, -d + 0.17],
              gold,
            )
        }
      }
    }
    for (const lip of c.jumps)
      if (d >= lip - 16 && d < lip) {
        for (let i = -14; i < 14; i++) {
          quad(
            ground(mid(d) + i, d, 0.1),
            ground(mid(d) + i + 1, d, 0.1),
            ground(mid(d + 1) + i + 1, d + 1, 0.1),
            ground(mid(d + 1) + i, d + 1, 0.1),
            (d + Math.abs(i)) % 5 === 0 ? white : coral,
          )
        }
      }
    if (d >= 580 && d < 761 && d % 10 === 0)
      arch(mid(d), d, 16, 1.35, d % 20 ? teal : 0x6255fe, 12, 4)
  }
  function crystal(x, d, size, color) {
    const y = h(x, -d) - 1
    for (let j = 0; j < 6; j++) {
      function point(n, f, r) {
        const a = (n * Math.PI) / 3
        return [x + Math.cos(a) * r, y + size * f, -d + Math.sin(a) * r]
      }
      const tint = new THREE.Color(color).multiplyScalar(0.56 + 0.085 * j)
      quad(
        point(j, 0, 3.7),
        point(j + 1, 0, 3.7),
        point(j + 1, 0.66, 2.8),
        point(j, 0.66, 2.8),
        tint,
      )
      quad(
        point(j, 0.66, 2.8),
        point(j + 1, 0.66, 2.8),
        point(j + 1, 1, 0.1),
        point(j, 1, 0.1),
        tint.lerp(new THREE.Color(white), 0.44),
      )
    }
  }
  for (let d = 901; d < 952; d += 7)
    if (inChunk(d)) crystal(0, d, 11 + 7 * Math.cos(d) ** 2, 0x663aca)
  for (let d = 12; d < c.length; d += 21)
    if (inChunk(d))
      for (const sign of [-1, 1]) {
        crystal(
          mid(d) + sign * (20 + 3 * Math.sin(d)),
          d,
          10 + 6 * Math.sin(d * sign),
          d % 2 ? 0x3dd5ed : 0x8b79ff,
        )
      }
  if (!pos.length) return
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3))
  geo.setIndex(indices)
  group.add(
    new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
      }),
    ),
  )
}
