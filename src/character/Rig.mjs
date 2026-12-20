import { riderParts } from './Parts.mjs'
import { armChain, legChain, riderBody } from './Pose.mjs'
import { normalizeLoadout } from './Loadout.mjs'

const rigUp = new THREE.Vector3(0, 1, 0)
const rigA = new THREE.Vector3(),
  rigB = new THREE.Vector3()

function rigMaterials(colors, ghost) {
  const mats = {}
  if (ghost) {
    const glass = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.38,
      roughness: 0.2,
    })
    for (const k of Object.keys(colors)) mats[k] = glass
    return mats
  }
  for (const [k, hex] of Object.entries(colors)) {
    const opts = { color: new THREE.Color(hex), roughness: 0.5 }
    if (k === 'jacket') Object.assign(opts, { roughness: 0.45, emissive: new THREE.Color(hex).multiplyScalar(0.12) })
    if (k === 'lens') Object.assign(opts, { roughness: 0.1, metalness: 0.6 })
    if (k === 'skis' || k === 'helmet') opts.roughness = 0.28
    mats[k] = new THREE.MeshStandardMaterial(opts)
  }
  return mats
}

// A unit-height cylinder stretched between two joints each frame.
function rigLimb(rTop, rBottom, mat) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, 1, 8), mat)
  mesh.userData.overlap = Math.min(rTop, rBottom)
  return mesh
}
function placeLimb(mesh, from, to) {
  rigA.fromArray(from)
  rigB.fromArray(to).sub(rigA)
  const len = rigB.length()
  mesh.position.copy(rigA).addScaledVector(rigB, 0.5)
  mesh.quaternion.setFromUnitVectors(rigUp, rigB.normalize())
  mesh.scale.set(1, len + mesh.userData.overlap, 1)
}

function disposeTree(obj) {
  obj.traverse((o) => {
    if (o.geometry) o.geometry.dispose()
    if (o.material?.map) o.material.map.dispose()
  })
}

/**
 * Joint hierarchy:
 * root → ski.L/R (boots + skis), lean → hips → chest → head, back, arms, hands → poles.
 * Thighs and shins live in root space and are solved from hip to ankle each frame.
 */
export function buildRig(loadoutInput, { ghost = false } = {}) {
  const root = new THREE.Group()
  root.name = 'rider'
  const joints = {}
  const join = (name, parent) => {
    const g = new THREE.Group()
    g.name = name
    parent.add(g)
    joints[name] = g
    return g
  }
  join('ski.L', root).rotation.order = 'YZX'
  join('ski.R', root).rotation.order = 'YZX'
  const lean = join('lean', root)
  const hips = join('hips', lean)
  const chest = join('chest', hips)
  chest.rotation.order = 'YXZ'
  const head = join('head', chest)
  head.position.fromArray(riderBody.head)
  head.rotation.order = 'YXZ'
  for (const k of ['L', 'R']) {
    join('hand.' + k, chest)
    join('pole.' + k, joints['hand.' + k])
  }
  const dressing = new THREE.Group() // everything that changes with the loadout
  root.add(dressing)

  let limbs = null,
    owned = [],
    mats = null
  function dress(raw) {
    for (const o of owned) {
      o.parent?.remove(o)
      disposeTree(o)
    }
    if (mats) new Set(Object.values(mats)).forEach((m) => m.dispose())
    owned = []
    const loadout = normalizeLoadout(raw)
    mats = rigMaterials(loadout.colors, ghost)
    const attach = (parent, obj) => {
      parent.add(obj)
      owned.push(obj)
      obj.traverse((o) => {
        if (o.isMesh) o.castShadow = !ghost
      })
      return obj
    }
    const { parts } = loadout
    const armMat = parts.top === 'vest' ? mats.accent : mats.jacket
    for (const k of ['L', 'R']) {
      const ski = attach(joints['ski.' + k], riderParts.skis[parts.skis](mats))
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.34), mats.boots)
      boot.position.set(0, 0.14, 0.02)
      ski.add(boot)
      attach(joints['hand.' + k], new THREE.Mesh(new THREE.SphereGeometry(0.105, 8, 6), mats.gloves))
      attach(joints['pole.' + k], riderParts.poles[parts.poles](mats))
    }
    attach(hips, new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.24, 0.3), mats.pants)).position.set(0, -0.02, 0.01)
    attach(chest, riderParts.top[parts.top](mats))
    attach(chest, riderParts.back[parts.back](mats))
    if (loadout.bib && !ghost)
      attach(chest, riderParts.bib(loadout.bib, loadout.colors, riderParts.torsoDepth[parts.top]))
    attach(chest, new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.14, 10), mats.accent)).position.set(0, 0.62, -0.01)
    attach(head, new THREE.Mesh(new THREE.SphereGeometry(0.235, 12, 10), mats.accent))
    attach(head, riderParts.headwear[parts.headwear](mats))
    attach(head, riderParts.eyewear[parts.eyewear](mats))
    limbs = {
      thighL: attach(dressing, rigLimb(0.112, 0.138, mats.pants)),
      thighR: attach(dressing, rigLimb(0.112, 0.138, mats.pants)),
      shinL: attach(dressing, rigLimb(0.098, 0.112, mats.pants)),
      shinR: attach(dressing, rigLimb(0.098, 0.112, mats.pants)),
      upperL: attach(chest, rigLimb(0.095, 0.112, armMat)),
      upperR: attach(chest, rigLimb(0.095, 0.112, armMat)),
      foreL: attach(chest, rigLimb(0.085, 0.095, armMat)),
      foreR: attach(chest, rigLimb(0.085, 0.095, armMat)),
    }
    return loadout
  }

  function apply(pose) {
    for (const [k, side] of [
      ['L', -1],
      ['R', 1],
    ]) {
      const s = pose.skis[k],
        ski = joints['ski.' + k]
      ski.position.set(s.x, s.y, s.z)
      ski.rotation.set(0, s.yaw, s.roll)
      const leg = legChain(pose, side)
      placeLimb(limbs['thigh' + k], leg.hip, leg.knee)
      placeLimb(limbs['shin' + k], leg.knee, leg.ankle)
      const arm = armChain(pose, side)
      placeLimb(limbs['upper' + k], arm.shoulder, arm.elbow)
      placeLimb(limbs['fore' + k], arm.elbow, arm.hand)
      joints['hand.' + k].position.fromArray(arm.hand)
      joints['pole.' + k].rotation.x = pose.poles[k]
    }
    lean.rotation.z = pose.lean
    hips.position.set(0, pose.hips.y, pose.hips.z)
    chest.rotation.set(pose.spine.rx, pose.spine.ry, pose.spine.rz)
    head.rotation.set(pose.head.rx, pose.head.ry, 0)
  }

  const loadout = dress(loadoutInput)
  return { root, joints, apply, dress, loadout }
}
