export function createSnow(scene, { getTerrainHeight }, trailColor = 0x94a3b8) {
  const MAX_TRAIL_SEGS = 420
  const trailPositions = new Float32Array(MAX_TRAIL_SEGS * 4 * 3) // 2 lines * 2 verts * 3 coords
  const trailGeo = new THREE.BufferGeometry()
  trailGeo.setAttribute(
    'position',
    new THREE.BufferAttribute(trailPositions, 3),
  )
  const trailMat = new THREE.LineBasicMaterial({
    color: trailColor,
    transparent: true,
    opacity: 0.55,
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

  function addTrail(x, z, heading, grounded) {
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
  const pMat = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 0.16,
    transparent: true,
    opacity: 0.85,
  })
  const pPoints = new THREE.Points(pGeo, pMat)
  pPoints.frustumCulled = false
  scene.add(pPoints)
  let pCursor = 0

  function emitSpray(x, y, z, vx, vz, sideSign, heavy) {
    const count = heavy ? 4 : 2
    for (let i = 0; i < count; i++) {
      const idx = pCursor
      pCursor = (pCursor + 1) % MAX_PARTICLES
      pPos[idx * 3] = x + (Math.random() - 0.5) * 0.5
      pPos[idx * 3 + 1] = y + 0.12 + Math.random() * 0.2
      pPos[idx * 3 + 2] = z + (Math.random() - 0.5) * 0.5
      pVel[idx].set(
        vx * 0.2 + sideSign * (2.2 + Math.random() * 2.5),
        1.6 + Math.random() * 2.4,
        vz * 0.2 + (Math.random() - 0.5) * 1.5,
      )
      pLife[idx] = 0.45 + Math.random() * 0.35
    }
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
