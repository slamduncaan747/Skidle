import { skyline, buildSlope } from './Alpine.mjs'
import { createSkierMesh } from './Rider.mjs'
import { createSnow } from './Snow.mjs'

export function world(course) {
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(58, 1, 0.12, 320)
  const renderer = new THREE.WebGLRenderer({
    canvas: document.querySelector('#game'),
    alpha: true,
    antialias: true,
  })
  scene.fog = new THREE.Fog(0xe1f5ff, 42, 220)
  const sun = new THREE.DirectionalLight(0xfff2d4, 0.75)
  sun.position.set(7, 10, -4)
  scene.add(sun, new THREE.HemisphereLight(0xe2f5ff, 0x96b2e6, 0.92))
  const cull = buildSlope(scene, course),
    snow = createSnow(scene, course)
  const rider = createSkierMesh(scene),
    ghost = createSkierMesh(scene, true)
  const normal = new THREE.Vector3()
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1, 20),
    new THREE.MeshBasicMaterial({
      color: 0x426497,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    }),
  )
  shadow.scale.set(0.53, 1.36, 1)
  scene.add(shadow)
  let ratio,
    slow = 0,
    range
  function resize() {
    skyline(document.querySelector('#sky'))
    camera.aspect = innerWidth / innerHeight
    camera.fov = camera.aspect < 0.9 ? 70 : 58
    camera.updateProjectionMatrix()
    ratio = Math.min(
      devicePixelRatio,
      1.6,
      Math.sqrt(2100000 / (innerWidth * innerHeight)),
    )
    renderer.setPixelRatio(ratio)
    renderer.setSize(innerWidth, innerHeight, false)
    range = 220
    scene.fog.far = range
    slow = 0
  }
  resize()
  function adapt(dt) {
    slow = Math.max(0, slow + (dt > 0.026 ? 1 : -0.5))
    if (slow > 45 && ratio > 0.7) {
      ratio = Math.max(0.7, ratio * 0.8)
      renderer.setPixelRatio(ratio)
      range = 155
      scene.fog.far = range
      slow = 0
    }
  }
  function pose(model, p) {
    course.getTerrainNormal(p.x, p.z, normal)
    const pitch = Math.atan2(
      normal.z * Math.cos(p.heading) - normal.x * Math.sin(p.heading),
      normal.y,
    )
    model.root.position.set(p.x, p.y + 0.035, p.z)
    model.root.rotation.set(
      pitch * (p.grounded ? 1 : 0.2),
      -p.heading,
      0,
      'YXZ',
    )
    model.leanGroup.rotation.z = p.edgeLean
    model.flex(p.crouch)
    model.bodyGroup.position.y = -p.crouch * 0.135
    model.bodyGroup.rotation.x = -0.1 - p.crouch * 0.245
  }
  let focusY, focusX
  function draw(run, dt, intro) {
    const p = run.player
    pose(rider, p)
    const echo = run.replay()
    ghost.root.visible = !!echo && Math.hypot(p.x - echo.x, p.z - echo.z) > 0.7
    if (ghost.root.visible) pose(ghost, echo)
    const y = course.getTerrainHeight(p.x, p.z)
    shadow.position.set(
      p.x - 0.38,
      course.getTerrainHeight(p.x - 0.38, p.z + 0.35) + 0.08,
      p.z + 0.35,
    )
    course.getTerrainNormal(p.x, p.z, normal)
    shadow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal)
    shadow.rotateZ(-0.68)
    const smooth = 1 - Math.exp(-dt * 7)
    if (!dt) {
      focusY = y
      focusX = p.x
    }
    focusY += (y - focusY) * smooth
    focusX += (p.x - focusX) * smooth
    const back = intro ? (innerHeight < 730 ? 8.4 : 7.3) : 9
    camera.position.set(
      focusX,
      Math.max(
        focusY + (intro ? 3.5 : 5.6),
        course.getTerrainHeight(focusX, p.z + back) + 1.2,
      ),
      p.z + back,
    )
    camera.rotation.x = intro ? (innerHeight < 730 ? -0.316 : -0.292) : -0.325
    cull(-p.z, range)
    renderer.render(scene, camera)
  }
  return { draw, snow, resize, adapt }
}
