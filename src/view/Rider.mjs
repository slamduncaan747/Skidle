export function createSkierMesh(scene, isGhost = false) {
  const root = new THREE.Group()
  const leanGroup = new THREE.Group()
  const bodyGroup = new THREE.Group()
  root.add(leanGroup)
  leanGroup.add(bodyGroup)

  const gOpts = isGhost
    ? { color: 0x38bdf8, transparent: true, opacity: 0.38, roughness: 0.2 }
    : null
  const skiMat = new THREE.MeshStandardMaterial(
    gOpts || { color: 0x0f172a, roughness: 0.3 },
  )
  const bootMat = new THREE.MeshStandardMaterial(
    gOpts || { color: 0x1e293b, roughness: 0.5 },
  )
  const pantsMat = new THREE.MeshStandardMaterial(
    gOpts || { color: 0x1e293b, roughness: 0.7 },
  )
  const jacketMat = new THREE.MeshStandardMaterial(
    gOpts || { color: 0xff5315, emissive: 0x3d0901, roughness: 0.45 },
  )
  const helmetMat = new THREE.MeshStandardMaterial(
    gOpts || { color: 0x172a48, roughness: 0.25 },
  )
  const visorMat = new THREE.MeshStandardMaterial(
    gOpts || { color: 0x0284c7, roughness: 0.1, metalness: 0.6 },
  )
  const poleMat = new THREE.MeshStandardMaterial(
    gOpts || { color: 0xcbd5e1, roughness: 0.4 },
  )

  // Twin Skis (oriented along Z)
  const skiGeo = new THREE.BoxGeometry(0.13, 0.05, 1.85)
  const skiL = new THREE.Mesh(skiGeo, skiMat)
  skiL.position.set(-0.24, 0.04, 0)
  skiL.castShadow = !isGhost
  root.add(skiL)
  const skiR = new THREE.Mesh(skiGeo, skiMat)
  skiR.position.set(0.24, 0.04, 0)
  skiR.castShadow = !isGhost
  root.add(skiR)

  // Boots & Legs
  const legs = [-1, 1].map((side) => {
    const shin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.114, 0.099, 0.39, 8),
      pantsMat,
    )
    const thigh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.143, 0.113, 0.43, 8),
      pantsMat,
    )
    leanGroup.add(shin, thigh)
    return { side, shin, thigh }
  })
  function flex(amount) {
    for (const { side, shin, thigh } of legs) {
      const angle = 0.42 + amount * 0.33
      shin.rotation.x = -angle
      thigh.rotation.x = angle
      shin.position.set(
        side * 0.225,
        0.16 + 0.195 * Math.cos(angle),
        -0.195 * Math.sin(angle),
      )
      thigh.position.set(
        side * 0.2,
        0.16 + 0.59 * Math.cos(angle),
        -0.19 * Math.sin(angle),
      )
    }
  }
  const bootGeo = new THREE.BoxGeometry(0.16, 0.22, 0.34)
  const bootL = new THREE.Mesh(bootGeo, bootMat)
  bootL.position.set(-0.24, 0.14, 0)
  root.add(bootL)
  const bootR = new THREE.Mesh(bootGeo, bootMat)
  bootR.position.set(0.24, 0.14, 0)
  root.add(bootR)

  // Torso (Bright Orange Alpine Jacket)
  const torso = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.74, 0.36),
    jacketMat,
  )
  torso.position.set(0, 1.18, 0.02)
  torso.castShadow = !isGhost
  bodyGroup.add(torso)

  // Helmet & Goggles (facing -Z downhill)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), helmetMat)
  head.position.set(0, 1.74, -0.03)
  head.castShadow = !isGhost
  bodyGroup.add(head)
  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.13, 0.15),
    visorMat,
  )
  visor.position.set(0, 1.75, -0.22)
  bodyGroup.add(visor)

  // Ski Poles (angled back toward +Z)
  const poleGeo = new THREE.CylinderGeometry(0.02, 0.02, 1.25, 6)
  const poleL = new THREE.Mesh(poleGeo, poleMat)
  poleL.position.set(-0.48, 0.78, 0.24)
  poleL.rotation.x = 0.55
  bodyGroup.add(poleL)
  const poleR = new THREE.Mesh(poleGeo, poleMat)
  poleR.position.set(0.48, 0.78, 0.24)
  poleR.rotation.x = 0.55
  bodyGroup.add(poleR)

  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.115, 0.095, 0.54, 8),
      jacketMat,
    )
    arm.position.set(side * 0.39, 1.23, 0)
    arm.rotation.z = side * 0.36
    bodyGroup.add(arm)
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.112, 8, 6), bootMat)
    glove.position.set(side * 0.48, 0.99, -0.025)
    bodyGroup.add(glove)
  }
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.63, 0.095, 0.375),
    isGhost ? helmetMat : new THREE.MeshBasicMaterial({ color: 0xffedc4 }),
  )
  stripe.position.set(0, 1.36, 0.02)
  bodyGroup.add(stripe)
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(0.246, 0.246, 0.064, 16),
    stripe.material,
  )
  band.position.set(0, 1.742, -0.03)
  bodyGroup.add(band)
  const bag = new THREE.Mesh(
    new THREE.BoxGeometry(0.41, 0.48, 0.178),
    helmetMat,
  )
  bag.position.set(0, 1.215, 0.25)
  bodyGroup.add(bag)
  const pocket = new THREE.Mesh(
    new THREE.BoxGeometry(0.348, 0.23, 0.08),
    isGhost ? helmetMat : new THREE.MeshStandardMaterial({ color: 0x265374 }),
  )
  pocket.position.set(0, 1.132, 0.344)
  bodyGroup.add(pocket)
  const patch = new THREE.Mesh(
    new THREE.BoxGeometry(0.13, 0.048, 0.04),
    stripe.material,
  )
  patch.position.set(0, 1.333, 0.34)
  bodyGroup.add(patch)
  scene.add(root)
  return { root, leanGroup, bodyGroup, flex }
}
