// Merges many small shapes into one vertex-coloured mesh, so each streamed
// chunk costs one draw call per material layer.

const protoCache = new Map()

// Shared, non-indexed prototype shapes with normals. Every shape sits on y = 0
// unless noted, so props can be stacked by height.
export function prototype(key) {
  if (protoCache.has(key)) return protoCache.get(key)
  const [kind, ...args] = key.split(':')
  const n = args.map(Number)
  let geo
  if (kind === 'box') geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
  else if (kind === 'cone')
    geo = new THREE.ConeGeometry(1, 1, n[0] || 7, 1, true).translate(0, 0.5, 0)
  else if (kind === 'cyl')
    geo = new THREE.CylinderGeometry(1, 1, 1, n[0] || 8, 1, false).translate(
      0,
      0.5,
      0,
    )
  else if (kind === 'rock') geo = new THREE.DodecahedronGeometry(1, 0)
  else if (kind === 'ball') geo = new THREE.SphereGeometry(1, n[0] || 8, 6)
  else if (kind === 'torus')
    geo = new THREE.TorusGeometry(1, n[0] || 0.06, 6, n[1] || 24, Math.PI)
  else throw new Error('Unknown prototype ' + key)
  geo = geo.index ? geo.toNonIndexed() : geo
  geo.computeVertexNormals()
  if (kind === 'rock') faceNormals(geo)
  protoCache.set(key, geo)
  return geo
}

function faceNormals(geo) {
  const p = geo.attributes.position,
    nAttr = geo.attributes.normal
  const a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3()
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i)
    b.fromBufferAttribute(p, i + 1)
    c.fromBufferAttribute(p, i + 2)
    c.sub(b).cross(a.sub(b)).normalize()
    for (let k = 0; k < 3; k++) nAttr.setXYZ(i + k, c.x, c.y, c.z)
  }
}

const tmpV = new THREE.Vector3(),
  tmpN = new THREE.Vector3(),
  tmpNormalMatrix = new THREE.Matrix3(),
  tmpColor = new THREE.Color(),
  tmpObject = new THREE.Object3D(),
  tmpQuat = new THREE.Quaternion(),
  tmpMatrix = new THREE.Matrix4(),
  tmpScale = new THREE.Vector3(),
  UP = new THREE.Vector3(0, 1, 0)

export class MeshBuilder {
  constructor() {
    this.pos = []
    this.nrm = []
    this.col = []
  }
  get empty() {
    return !this.pos.length
  }
  // Append a prototype placed by { x, y, z, sx, sy, sz, rx, ry, rz }.
  // shade(localPosition, colour) may tint each vertex, for gradients and bands.
  shape(key, t, color, shade) {
    tmpObject.position.set(t.x || 0, t.y || 0, t.z || 0)
    tmpObject.rotation.set(t.rx || 0, t.ry || 0, t.rz || 0, 'YXZ')
    const s = t.s ?? 1
    tmpObject.scale.set(t.sx ?? s, t.sy ?? s, t.sz ?? s)
    tmpObject.updateMatrix()
    this.geometry(prototype(key), tmpObject.matrix, color, shade)
  }
  geometry(geo, matrix, color, shade) {
    const p = geo.attributes.position,
      nAttr = geo.attributes.normal
    tmpNormalMatrix.getNormalMatrix(matrix)
    const base = new THREE.Color(color)
    for (let i = 0; i < p.count; i++) {
      tmpV.fromBufferAttribute(p, i)
      tmpColor.copy(base)
      if (shade) shade(tmpV, tmpColor)
      tmpN.fromBufferAttribute(nAttr, i).applyMatrix3(tmpNormalMatrix).normalize()
      tmpV.applyMatrix4(matrix)
      this.pos.push(tmpV.x, tmpV.y, tmpV.z)
      this.nrm.push(tmpN.x, tmpN.y, tmpN.z)
      this.col.push(tmpColor.r, tmpColor.g, tmpColor.b)
    }
  }
  // A round post or rope from point a to point b.
  segment(a, b, radius, color) {
    const dir = tmpN.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const len = dir.length()
    tmpQuat.setFromUnitVectors(UP, dir.normalize())
    tmpMatrix.compose(tmpV.set(a[0], a[1], a[2]), tmpQuat, tmpScale.set(radius, len, radius))
    this.geometry(prototype('cyl:7'), tmpMatrix, color)
  }
  tri(a, b, c, color) {
    const col = color instanceof THREE.Color ? color : new THREE.Color(color)
    const ab = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const ac = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2])
    const nrm = ab.cross(ac).normalize()
    if (nrm.y < -0.2) nrm.negate()
    for (const v of [a, b, c]) {
      this.pos.push(v[0], v[1], v[2])
      this.nrm.push(nrm.x, nrm.y, nrm.z)
      this.col.push(col.r, col.g, col.b)
    }
  }
  quad(a, b, c, d, color) {
    this.tri(a, b, c, color)
    this.tri(a, c, d, color)
  }
  build(material) {
    if (this.empty) return null
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    geo.computeBoundingSphere()
    return new THREE.Mesh(geo, material)
  }
}
