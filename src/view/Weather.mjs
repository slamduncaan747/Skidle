// Falling snow around the camera. A theme turns it on with
// weather: { count, fall, drift, size, color, opacity }; storms blow sideways.
// The flakes live in a box that travels with the camera and wraps, so a
// few thousand points cover the whole run.
export function createWeather(scene, weather) {
  if (!weather) return { update() {} }
  const count = weather.count ?? 1500,
    box = [36, 22, 60]
  const pos = new Float32Array(count * 3),
    seedRand = weatherRand(97)
  for (let i = 0; i < count * 3; i++) pos[i] = seedRand() * box[i % 3]
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos.slice(), 3))
  const flakes = new THREE.Points(
    geo,
    new THREE.PointsMaterial({
      color: weather.color ?? 0xffffff,
      size: weather.size ?? 0.09,
      transparent: true,
      opacity: weather.opacity ?? 0.85,
      depthWrite: false,
      fog: true,
    }),
  )
  flakes.frustumCulled = false
  scene.add(flakes)
  const offset = [0, 0, 0]
  function update(camera, dt) {
    offset[0] += (weather.drift ?? 0) * dt
    offset[1] -= (weather.fall ?? 1.4) * dt
    const [w, h, l] = box
    const origin = [camera.position.x - w / 2, camera.position.y - h / 2, camera.position.z - l + 6]
    flakes.position.set(0, 0, 0)
    const a = geo.attributes.position.array
    for (let i = 0; i < count; i++) {
      for (let k = 0; k < 3; k++) {
        const size = box[k]
        const v = (((pos[i * 3 + k] + offset[k] - origin[k]) % size) + size) % size
        a[i * 3 + k] = origin[k] + v
      }
      // A little flutter so flakes don't fall in lockstep.
      a[i * 3] += Math.sin(offset[1] * 0.9 + i) * 0.25
    }
    geo.attributes.position.needsUpdate = true
  }
  return { update }
}

function weatherRand(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
