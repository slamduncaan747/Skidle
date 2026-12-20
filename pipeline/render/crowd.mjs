// Thousands of skiers in three draw calls: a dark kit mesh, a jacket mesh
// coloured per skier, and blob shadows. Proportions follow view/Rider.mjs.
function mergeBoxes(boxes) {
  const pos = [],
    nor = [],
    idx = []
  for (const [cx, cy, cz, sx, sy, sz, tilt = 0] of boxes) {
    const g = new THREE.BoxGeometry(sx, sy, sz)
    if (tilt) g.rotateX(tilt)
    g.translate(cx, cy, cz)
    const base = pos.length / 3
    pos.push(...g.attributes.position.array)
    nor.push(...g.attributes.normal.array)
    for (const i of g.index.array) idx.push(base + i)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  geo.setIndex(idx)
  return geo
}

const KIT = [
  [-0.24, 0.04, 0, 0.13, 0.05, 1.85], // skis
  [0.24, 0.04, 0, 0.13, 0.05, 1.85],
  [-0.24, 0.14, 0, 0.17, 0.22, 0.34], // boots
  [0.24, 0.14, 0, 0.17, 0.22, 0.34],
  [-0.22, 0.58, -0.06, 0.22, 0.78, 0.24, 0.22], // legs
  [0.22, 0.58, -0.06, 0.22, 0.78, 0.24, 0.22],
  [0, 1.74, -0.03, 0.46, 0.44, 0.46], // helmet
]
// The chase camera mostly sees backs, so the pack carries the colour too.
const JACKET = [
  [0, 1.18, 0.02, 0.64, 0.76, 0.38],
  [0, 1.22, 0.25, 0.44, 0.5, 0.2],
  [-0.4, 1.2, -0.02, 0.18, 0.56, 0.18, 0.35],
  [0.4, 1.2, -0.02, 0.18, 0.56, 0.18, 0.35],
]

export const JACKET_COLORS = [
  0xff5315, 0x1261fa, 0x14b8a6, 0xfacc15, 0xe11d48, 0x8b5cf6, 0x22c55e,
  0xf97316, 0x0ea5e9, 0xec4899, 0xffffff, 0x334155,
]
export const MEDAL_COLORS = [0xffc21a, 0xd9e2ec, 0xe08a4f]

export function createCrowd(scene, course, count) {
  const n = Math.max(1, count)
  const kitMesh = new THREE.InstancedMesh(
    mergeBoxes(KIT),
    new THREE.MeshLambertMaterial({ color: 0x172a48 }),
    n,
  )
  const jacketMesh = new THREE.InstancedMesh(
    mergeBoxes(JACKET),
    new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x220800 }),
    n,
  )
  const disc = new THREE.CircleGeometry(1, 14)
  disc.rotateX(-Math.PI / 2)
  const shadowMesh = new THREE.InstancedMesh(
    disc,
    new THREE.MeshBasicMaterial({
      color: 0x426497,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    }),
    n,
  )
  for (const mesh of [kitMesh, jacketMesh, shadowMesh]) {
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    scene.add(mesh)
  }
  const obj = new THREE.Object3D(),
    normal = new THREE.Vector3(),
    hidden = new THREE.Matrix4().makeScale(0, 0, 0),
    color = new THREE.Color()
  return {
    setColor(i, hex) {
      jacketMesh.setColorAt(i, color.setHex(hex))
      jacketMesh.instanceColor.needsUpdate = true
    },
    hide(i) {
      kitMesh.setMatrixAt(i, hidden)
      jacketMesh.setMatrixAt(i, hidden)
      shadowMesh.setMatrixAt(i, hidden)
    },
    // p: { x, y, z, heading, edgeLean, crouch, grounded }
    pose(i, p, scale = 1) {
      course.getTerrainNormal(p.x, p.z, normal)
      const pitch = Math.atan2(
        normal.z * Math.cos(p.heading) - normal.x * Math.sin(p.heading),
        normal.y,
      )
      obj.position.set(p.x, p.y + 0.035, p.z)
      obj.rotation.set(
        pitch * (p.grounded ? 1 : 0.2) - p.crouch * 0.18,
        -p.heading,
        p.edgeLean,
        'YXZ',
      )
      obj.scale.set(scale, scale * (1 - p.crouch * 0.2), scale)
      obj.updateMatrix()
      kitMesh.setMatrixAt(i, obj.matrix)
      jacketMesh.setMatrixAt(i, obj.matrix)
      const gy = course.getTerrainHeight(p.x - 0.3, p.z + 0.3)
      obj.position.set(p.x - 0.3, gy + 0.07, p.z + 0.3)
      obj.rotation.set(pitch, -p.heading, 0, 'YXZ')
      obj.scale.set(0.55 * scale, 1, 1.25 * scale)
      obj.updateMatrix()
      shadowMesh.setMatrixAt(i, obj.matrix)
    },
    commit() {
      kitMesh.instanceMatrix.needsUpdate = true
      jacketMesh.instanceMatrix.needsUpdate = true
      shadowMesh.instanceMatrix.needsUpdate = true
    },
  }
}
