import { addCometArt } from './CometArt.mjs'
function randomStream(seed) {
  return () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}

// Paint the distant skyline once. The chase camera always faces downhill.
export function skyline(canvas) {
  const rand = randomStream(341)
  const scale = Math.min(Math.max(1.5, devicePixelRatio), 2.5)
  const w = (canvas.width = innerWidth * scale),
    h = (canvas.height = innerHeight * scale)
  const ctx = canvas.getContext('2d'),
    sky = ctx.createLinearGradient(0, 0, 0, h * 0.49)
  sky.addColorStop(0, '#369bd5')
  sky.addColorStop(0.68, '#b9ecff')
  sky.addColorStop(1, '#fff4dd')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, h)
  const x = w * 0.81,
    y = h * (w < h ? 0.179 : 0.124),
    r = Math.min(w, h) * 0.047
  const light = ctx.createRadialGradient(x, y, r, x, y, r * 5)
  light.addColorStop(0, '#fff9ce')
  light.addColorStop(1, '#ffefd000')
  ctx.fillStyle = light
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#fffdf1'
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
  function tri(a, b, c, color) {
    ctx.fillStyle = ctx.strokeStyle = color
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(...a)
    ctx.lineTo(...b)
    ctx.lineTo(...c)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  }
  for (let layer = 0; layer < 3; layer++) {
    const n = w < h ? 40 : 90,
      ridge = []
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        peak = Math.abs(((t * (w < h ? 2.45 : 5.3) + layer * 0.39) % 1) - 0.5)
      ridge.push([
        t * w,
        h *
          ((w < h ? 0.177 : 0.115) +
            layer * 0.092 +
            peak * 0.28 +
            rand() * 0.044 +
            0.075 * Math.sin(t * Math.PI)),
      ])
    }
    for (let j = 1; j <= 6; j++) {
      let last, prev
      for (let i = 0; i <= n; i++) {
        const a = ridge[i],
          b = [
            a[0] + (rand() - 0.53) * w * 0.032,
            a[1] + h * (0.045 + rand() * 0.043),
          ]
        if (i) {
          const lit = a[1] > prev[1]
          const colors =
            layer === 0
              ? ['#fefcf3', '#c6e4f6', '#94bfdf']
              : layer === 1
                ? ['#f2fbff', '#9ec6e6', '#6495c1']
                : ['#a7cfe4', '#709fc1', '#487fa5']
          tri(prev, a, last, colors[j < 3 && lit ? 0 : 1])
          tri(last, b, a, colors[lit && j < 2 ? 1 : 2])
        }
        prev = a
        last = b
        ridge[i] = b
      }
    }
  }
  const mist = ctx.createLinearGradient(0, h * 0.25, 0, h * 0.53)
  mist.addColorStop(0, '#d9f1ff00')
  mist.addColorStop(1, '#e1f5ff')
  ctx.fillStyle = mist
  ctx.fillRect(0, 0, w, h)
}

export function buildSlope(scene, c) {
  const rand = randomStream(77),
    height = c.getTerrainHeight
  const chunks = []
  const middle = (d) => c.center?.(d) ?? 0
  const flakes = new Uint8Array(256 * 256 * 4)
  for (let i = 0; i < flakes.length; i += 4) {
    const shade = 242 + Math.random() * 13
    flakes[i] = flakes[i + 1] = flakes[i + 2] = shade
    flakes[i + 3] = 255
  }
  const grain = new THREE.DataTexture(flakes, 256, 256, THREE.RGBAFormat)
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping
  grain.generateMipmaps = true
  grain.minFilter = THREE.LinearMipmapLinearFilter
  grain.magFilter = THREE.LinearFilter
  grain.anisotropy = 4
  grain.needsUpdate = true
  const matte = new THREE.MeshBasicMaterial({
    vertexColors: true,
    map: grain,
    side: THREE.DoubleSide,
  })
  const pine = new THREE.ConeGeometry(1, 1, 7, 1, true)
  const wood = new THREE.BoxGeometry(1, 1, 1)
  const flat = new THREE.MeshLambertMaterial()
  const solid = new THREE.MeshBasicMaterial()
  const shade = new THREE.MeshBasicMaterial({
    color: 0x5384bc,
    transparent: true,
    opacity: 0.19,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const shadowGeo = new THREE.CircleGeometry(1, 8)
  for (let start = -40; start < c.length + 80; start += 80) {
    const group = new THREE.Group()
    scene.add(group)
    chunks.push({ group, start })
    const pos = [],
      uv = [],
      rgb = [],
      indices = [],
      cols = 64
    for (let j = 0; j <= 80; j++) {
      const z = -start - j
      for (let i = 0; i <= cols; i++) {
        const x = middle(-z) + (i - cols / 2) * 1.5,
          type = c.getSurfaceType(x, z)
        const base =
          type === 'ICE' ? 0x75d7fa : type === 'POWDER' ? 0xc5dcf7 : 0xf3f9ff
        const color = new THREE.Color(base)
        const band = Math.abs(x - middle(-z))
        uv.push(x / 10, z / 10)
        color.multiplyScalar(
          0.972 + rand() * 0.028 - 0.055 * Math.cos(z * 0.075 + x * 0.12) ** 8,
        )
        if (band > 18)
          color.lerp(
            new THREE.Color(0x80add7),
            Math.min(0.66, (band - 18) * 0.022),
          )
        if (band === 18) color.lerp(new THREE.Color(0x84bedf), 0.36)
        pos.push(x, height(x, z), z)
        rgb.push(color.r, color.g, color.b)
        const k = j * (cols + 1) + i
        if (i && j)
          indices.push(k - cols - 2, k - cols - 1, k, k, k - 1, k - cols - 2)
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    geo.setIndex(indices)
    group.add(new THREE.Mesh(geo, matte))
    const firs = [],
      boxes = [],
      shadows = []
    function tree(x, z, h) {
      const y = height(x, z)
      boxes.push([x, y + h * 0.16, z, 0.047 * h, 0.47 * h, 0.047 * h, 0x493942])
      for (let j = 0; j < 3; j++) {
        const radius = h * (0.23 - j * 0.044),
          mid = y + h * (0.38 + j * 0.22)
        firs.push([
          x,
          mid,
          z,
          radius,
          0.52 * h,
          radius,
          j ? 0x205369 : 0x153954,
        ])
        firs.push([
          x,
          mid + 0.084 * h,
          z,
          radius * 0.91,
          0.37 * h,
          radius * 0.91,
          0xe1f5ff,
        ])
      }
      shadows.push([
        x - h * 0.28,
        y + 0.12,
        z + h * 0.21,
        h * 0.14,
        h * 0.5,
        1,
        0xffffff,
      ])
    }
    for (let j = 0; j < 36; j++)
      for (const sign of [-1, 1]) {
        const z = -start - rand() * 80
        if (-z > 0)
          tree(middle(-z) + sign * (24 + rand() * 20), z, 5 + rand() * 12)
      }
    for (const t of c.trees)
      if (-t.z >= start && -t.z < start + 80) tree(t.x, t.z, 6)
    for (let d = Math.max(10, start + 10); d < start + 80; d += 20)
      for (const sign of [-1, 1]) {
        const x = middle(d) + sign * 18,
          y = height(x, -d)
        boxes.push(
          [x, y + 0.63, -d, 0.1, 1.5, 0.1, 0x29466a],
          [x, y + 1.3, -d, 0.14, 0.42, 0.14, 0xff5320],
        )
      }
    if (c.center) addCometArt(group, c, start)
    else
      for (const g of c.gates)
        if (-g.z >= start && -g.z < start + 80) {
          const y = height(g.x, g.z),
            col = g.side === 'LEFT' ? 0xff303c : 0x1261fa
          boxes.push(
            [g.x, y + 1.7, g.z, 0.14, 3.6, 0.14, col],
            [g.x - Math.sign(g.x) * 1.1, y + 2.7, g.z, 2.2, 1.27, 0.1, col],
          )
        }
    for (const d of c.rollers)
      if (d >= start && d < start + 80) {
        for (let x = -17; x <= 17; x++)
          boxes.push([x, height(x, -d) + 0.06, -d, 1, 0.09, 0.65, 0x1cc6ab])
      }
    for (const d of [6, c.length])
      if (d >= start && d < start + 80) {
        const half = d === 6 ? 6 : 18,
          y = height(0, -d)
        for (const sign of [-1, 1]) {
          boxes.push(
            [sign * half, y + 2, -d, 0.42, 5, 0.42, 0x162e4b],
            [sign * half, y + 1, -d, 0.65, 2.6, 0.7, 0xff5022],
          )
          if (d === 6)
            boxes.push([
              sign * (half + 0.56),
              y + 3.12,
              -d,
              1.12,
              2.9,
              0.16,
              0xff5022,
            ])
        }
        if (d === c.length) {
          boxes.push([0, y + 4.5, -d, half * 2, 1, 0.4, 0x162e4b])
          for (let i = -18; i < 18; i++)
            boxes.push([
              i + 0.5,
              y + 4.5,
              -d + 0.22,
              1,
              0.5,
              0.06,
              i % 2 ? 0xffffff : 0xff5022,
            ])
        }
      }
    function batch(geometry, mat, items) {
      if (!items.length) return
      const mesh = new THREE.InstancedMesh(geometry, mat, items.length),
        obj = new THREE.Object3D()
      items.forEach(([x, y, z, a, b, l, col], i) => {
        obj.position.set(x, y, z)
        obj.scale.set(a, b, l)
        if (mat === shade) {
          obj.rotation.set(-Math.PI / 2 - 0.22, 0, 1.06)
          obj.position.y = height(x, z) + 0.16
        }
        obj.updateMatrix()
        mesh.setMatrixAt(i, obj.matrix)
        if (mat !== shade) mesh.setColorAt(i, new THREE.Color(col))
      })
      mesh.frustumCulled = false
      group.add(mesh)
    }
    batch(pine, flat, firs)
    batch(wood, solid, boxes)
    batch(shadowGeo, shade, shadows)
  }
  return (distance, range) => {
    for (const { start, group } of chunks)
      group.visible = start + 80 > distance - 14 && start < distance + range
  }
}
