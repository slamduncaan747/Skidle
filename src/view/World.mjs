import { skyline, buildSlope } from './Alpine.mjs'
import { createRider } from './Rider.mjs'
import { createSnow } from './Snow.mjs'

export function world(course, loadout) {
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(58, 1, 0.12, 320)
  const renderer = new THREE.WebGLRenderer({
    canvas: document.querySelector('#game'),
    alpha: true,
    antialias: true,
  })
  scene.fog = new THREE.Fog(0xe1f5ff, 72, 245)
  const sun = new THREE.DirectionalLight(0xfff2d4, 0.75)
  sun.position.set(7, 10, -4)
  scene.add(sun, new THREE.HemisphereLight(0xe2f5ff, 0x96b2e6, 0.92))
  const cull = buildSlope(scene, course),
    snow = createSnow(scene, course)
  const rider = createRider(scene, loadout),
    ghost = createRider(scene, loadout, true)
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
      2.5,
      Math.max(1, Math.sqrt(3600000 / (innerWidth * innerHeight))),
    )
    renderer.setPixelRatio(ratio)
    renderer.setSize(innerWidth, innerHeight, false)
    range = 245
    scene.fog.far = range
    slow = 0
  }
  resize()
  function adapt(dt) {
    slow = Math.min(120, Math.max(0, slow + (dt > 0.028 ? 1 : -0.5)))
    if (slow > 60 && range > 170) {
      range = 170
      scene.fog.far = range
    }
    if (slow < 10 && range < 245) {
      range = 245
      scene.fog.far = range
    }
  }
  function pose(model, p, cues, phase, dt) {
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
    return model.update(p, cues, phase, dt)
  }
  let focusY, focusX
  function draw(run, dt, intro, cues = {}) {
    const p = run.player
    if (!dt) {
      rider.reset()
      ghost.reset()
    }
    const phase = intro
      ? 'ready'
      : run.done
        ? 'finish'
        : run.frames < 45
          ? 'push'
          : 'race'
    pose(rider, p, cues, phase, dt)
    const echo = run.replay()
    ghost.root.visible = !!echo && Math.hypot(p.x - echo.x, p.z - echo.z) > 0.7
    if (echo) {
      // Old ghosts store no air flag, so read it from the height above the snow.
      echo.grounded = echo.y - course.getTerrainHeight(echo.x, echo.z) < 0.08
      if (ghost.root.visible) pose(ghost, echo, {}, phase === 'push' ? 'push' : 'race', dt)
    }
    const y = course.getTerrainHeight(p.x, p.z)
    shadow.position.set(
      p.x - 0.38,
      course.getTerrainHeight(p.x - 0.38, p.z + 0.35) + 0.08,
      p.z + 0.35,
    )
    course.getTerrainNormal(p.x, p.z, normal)
    shadow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal)
    shadow.rotateZ(-0.68)
    const smooth = 1 - Math.exp(-dt * 9)
    const baseFov = camera.aspect < 0.9 ? 70 : 58
    const kick = Math.max(0, ((run.boostUntil ?? 0) - run.frames) / 48)
    const fov = baseFov + kick * 7
    if (camera.fov !== fov) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    if (!dt) {
      focusY = y
      focusX = p.x
    }
    focusY += (Math.max(y, p.y - 1) - focusY) * smooth
    focusX += (p.x - focusX) * smooth
    const back = intro ? (innerHeight < 730 ? 8.4 : 7.3) : 9
    camera.position.set(
      focusX - Math.sin(p.velAngle) * 2,
      Math.max(
        focusY + (intro ? 3.5 : 5.6),
        course.getTerrainHeight(focusX, p.z + back) + 1.2,
      ),
      p.z + back,
    )
    camera.rotation.x = intro ? (innerHeight < 730 ? -0.316 : -0.292) : -0.325
    camera.rotation.order = 'YXZ'
    camera.rotation.y = -p.velAngle * 0.34
    cull(-p.z, range)
    renderer.render(scene, camera)
  }
  return { draw, snow, resize, adapt, dress: rider.dress }
}
