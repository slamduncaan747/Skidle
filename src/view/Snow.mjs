export function createSnow(scene, { getTerrainHeight }) {
  const MAX_TRAIL_SEGS = 420
  const trailPositions = new Float32Array(MAX_TRAIL_SEGS * 4 * 3) // 2 lines * 2 verts * 3 coords
  const trailColors = new Float32Array(trailPositions.length)
  const trailGeo = new THREE.BufferGeometry()
  trailGeo.setAttribute(
    'position',
    new THREE.BufferAttribute(trailPositions, 3),
  )
  trailGeo.setAttribute('color', new THREE.BufferAttribute(trailColors, 3))
  const trailMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.75,
  })
  const trailLines = new THREE.LineSegments(trailGeo, trailMat)
  trailLines.frustumCulled = false
  scene.add(trailLines)

  let trailIdx = 0
  let prevL = null,
    prevR = null

  function resetTrail() {
    trailPositions.fill(0)
    trailGeo.attributes.position.needsUpdate = true
    trailIdx = 0
    prevL = null
    prevR = null
  }

  function addTrail(x, z, heading, grounded, linked, technique) {
    if (!grounded) {
      prevL = null
      prevR = null
      return
    }
    const cosH = Math.cos(heading),
      sinH = Math.sin(heading)
    const off = 0.24
    // Right vector of skier facing (sinH, 0, -cosH) is (cosH, 0, sinH)
    const rx = cosH * off,
      rz = sinH * off
    const curL = new THREE.Vector3(
      x - rx,
      getTerrainHeight(x - rx, z - rz) + 0.05,
      z - rz,
    )
    const curR = new THREE.Vector3(
      x + rx,
      getTerrainHeight(x + rx, z + rz) + 0.05,
      z + rz,
    )

    if (prevL && prevR && prevL.distanceToSquared(curL) > 0.16) {
      const base = trailIdx * 12
      trailPositions[base + 0] = prevL.x
      trailPositions[base + 1] = prevL.y
      trailPositions[base + 2] = prevL.z
      trailPositions[base + 3] = curL.x
      trailPositions[base + 4] = curL.y
      trailPositions[base + 5] = curL.z
      trailPositions[base + 6] = prevR.x
      trailPositions[base + 7] = prevR.y
      trailPositions[base + 8] = prevR.z
      trailPositions[base + 9] = curR.x
      trailPositions[base + 10] = curR.y
      trailPositions[base + 11] = curR.z
      const shade = linked
        ? 0x00c8bf
        : technique === 'Loaded'
          ? 0x4385b1
          : 0x9cb0c5
      for (let v = 0; v < 12; v += 3) {
        trailColors[base + v] = (shade >> 16) / 255
        trailColors[base + v + 1] = ((shade >> 8) & 255) / 255
        trailColors[base + v + 2] = (shade & 255) / 255
      }
      trailGeo.attributes.color.needsUpdate = true
      trailIdx = (trailIdx + 1) % MAX_TRAIL_SEGS
      trailGeo.attributes.position.needsUpdate = true
      prevL.copy(curL)
      prevR.copy(curR)
    } else if (!prevL) {
      prevL = curL
      prevR = curR
    }
  }

  // Snow Spray Particle Pool
  const MAX_PARTICLES = 180
  const pPos = new Float32Array(MAX_PARTICLES * 3)
  const pVel = []
  const pLife = new Float32Array(MAX_PARTICLES)
  for (let i = 0; i < MAX_PARTICLES; i++) pVel.push(new THREE.Vector3())
  const pGeo = new THREE.BufferGeometry()
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3))
  const disc = document.createElement('canvas')
  disc.width = disc.height = 32
  const brush = disc.getContext('2d')
  const gradient = brush.createRadialGradient(16, 16, 2, 16, 16, 16)
  gradient.addColorStop(0, 'white')
  gradient.addColorStop(0.65, '#ffffffdc')
  gradient.addColorStop(1, '#ffffff00')
  brush.fillStyle = gradient
  brush.fillRect(0, 0, 32, 32)
  const colors = new Float32Array(MAX_PARTICLES * 3)
  pGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const pMat = new THREE.PointsMaterial({
    map: new THREE.CanvasTexture(disc),
    vertexColors: true,
    depthWrite: false,
    size: 0.21,
    transparent: true,
    opacity: 0.85,
  })
  const pPoints = new THREE.Points(pGeo, pMat)
  pPoints.frustumCulled = false
  scene.add(pPoints)
  let pCursor = 0

  function emitSpray(x, y, z, vx, vz, sideSign, heavy, burst = false) {
    const count = burst ? 36 : heavy ? 7 : 2
    for (let i = 0; i < count; i++) {
      const idx = pCursor
      pCursor = (pCursor + 1) % MAX_PARTICLES
      const side = burst ? (i % 2 ? 1 : -1) : sideSign
      const tinted = burst && i % 3 !== 0
      colors[idx * 3] = tinted ? 0.08 : heavy && i % 3 === 0 ? 0.55 : 1
      colors[idx * 3 + 1] = tinted ? 0.95 : heavy && i % 3 === 0 ? 0.76 : 1
      colors[idx * 3 + 2] = tinted ? 0.86 : 1
      pPos[idx * 3] = x + (Math.random() - 0.5) * 0.5
      pPos[idx * 3 + 1] = y + 0.12 + Math.random() * 0.2
      pPos[idx * 3 + 2] = z + (Math.random() - 0.5) * 0.5
      pVel[idx].set(
        vx * (burst ? 0.64 : 0.29) +
          side *
            (burst
              ? 4 + Math.random() * 8
              : heavy
                ? 3 + Math.random() * 5
                : 2 + Math.random() * 2),
        (burst ? 2 : 1) + Math.random() * (heavy ? 4 : 1.6),
        vz * (burst ? 0.64 : 0.29) + (Math.random() - 0.5) * 1.5,
      )
      pLife[idx] = burst
        ? 0.19 + Math.random() * 0.16
        : 0.25 + Math.random() * 0.24
    }
    pGeo.attributes.color.needsUpdate = true
  }

  function updateParticles(dt) {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (pLife[i] > 0) {
        pLife[i] -= dt
        pVel[i].y -= 9.8 * dt
        pPos[i * 3] += pVel[i].x * dt
        pPos[i * 3 + 1] += pVel[i].y * dt
        pPos[i * 3 + 2] += pVel[i].z * dt
        if (pLife[i] <= 0) pPos[i * 3 + 1] = -999
      } else {
        pPos[i * 3 + 1] = -999
      }
    }
    pGeo.attributes.position.needsUpdate = true
  }
  return {
    addTrail,
    emitSpray,
    updateParticles,
    reset() {
      resetTrail()
      pLife.fill(0)
      updateParticles(0)
    },
  }
}
