import { noise2, randomStream } from './Random.mjs'

// Snow texture shared by every chunk: fine grain plus groomer corduroy.
export function snowMaterial(snow) {
  const size = 256,
    data = new Uint8Array(size * size * 4)
  const rand = randomStream(4242)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const ribs = 0.5 + 0.5 * Math.sin((x / size) * Math.PI * 2 * 64)
      let v = 1 - snow.grain * rand() - snow.corduroy * ribs
      if (rand() > 0.997) v = 1
      const i = (y * size + x) * 4
      data[i] = data[i + 1] = data[i + 2] = Math.round(255 * v)
      data[i + 3] = 255
    }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.anisotropy = 8
  tex.needsUpdate = true
  return new THREE.MeshLambertMaterial({ vertexColors: true, map: tex })
}

// Lateral sample offsets: dense on the piste, coarser out on the banks.
function terrainColumns(width) {
  const xs = []
  for (let x = -36; x <= 36; x += 1.5) xs.push(x)
  let step = 3
  for (let x = 36 + step; x < width + step; x += step, step = Math.min(8, step + 1)) {
    xs.push(x)
    xs.unshift(-x)
  }
  return xs
}

// Build the snow surface for distances [start, start + length).
export function buildTerrain(ctx, length) {
  const { course, theme, mid, start, art } = ctx
  const snow = theme.snow,
    terrainArt = art.terrain || {}
  const width = terrainArt.width ?? 60,
    piste = terrainArt.pisteHalf ?? 18
  const xs = terrainColumns(width),
    cols = xs.length - 1
  const pos = [],
    nrm = [],
    uv = [],
    rgb = [],
    indices = []
  const normal = new THREE.Vector3(),
    color = new THREE.Color()
  const base = {
    GROOMED: new THREE.Color(snow.groomed),
    ICE: new THREE.Color(snow.ice),
    POWDER: new THREE.Color(snow.powder),
  }
  const offPiste = new THREE.Color(snow.offPiste),
    edgeLine = new THREE.Color(snow.edgeLine),
    white = new THREE.Color(0xffffff)
  for (let j = 0; j <= length; j++) {
    const d = start + j,
      z = -d,
      m = mid(d)
    for (let i = 0; i <= cols; i++) {
      const x = m + xs[i],
        type = course.getSurfaceType(x, z)
      color.copy(base[type] || base.GROOMED)
      const n = noise2(x * 0.08, d * 0.05)
      if (type === 'ICE') {
        // Long glassy streaks running downhill.
        const streak = noise2(x * 0.7, d * 0.04)
        color.lerp(white, 0.28 * streak * streak)
        color.multiplyScalar(0.94 + 0.08 * n)
      } else if (type === 'POWDER') {
        const ripple = 0.5 + 0.5 * Math.sin(d * 0.8 + x * 0.3 + n * 5)
        color.multiplyScalar(0.965 + 0.035 * ripple)
      } else color.multiplyScalar(0.975 + 0.025 * n)
      // Distance outside the piste. Multi-lane tracks measure to the nearest lane.
      const out = course.edgeDistance
        ? course.edgeDistance(x, d)
        : Math.abs(xs[i]) - piste
      if (out > 0) color.lerp(offPiste, Math.min(0.6, out * 0.035))
      const edge = Math.max(0, 1 - Math.abs(out) / 1.6)
      if (edge) color.lerp(edgeLine, edge * 0.3)
      course.getTerrainNormal(x, z, normal)
      pos.push(x, course.getTerrainHeight(x, z), z)
      nrm.push(normal.x, normal.y, normal.z)
      uv.push(x / 10, z / 10)
      rgb.push(color.r, color.g, color.b)
      const k = j * (cols + 1) + i
      if (i && j)
        indices.push(k - cols - 2, k - cols - 1, k, k, k - 1, k - cols - 2)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  geo.computeBoundingSphere()
  return new THREE.Mesh(geo, ctx.materials.snow)
}
