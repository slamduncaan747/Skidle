import { FollowCamera, racePitch } from './FollowCamera.mjs'
import { buildLevel } from '../gfx/Level.mjs'
import { createSkyDome } from '../gfx/Sky.mjs'
import { createRider } from './Rider.mjs'
import { createSnow } from './Snow.mjs'
import { createWeather } from './Weather.mjs'

export function world(course, loadout) {
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(58, 1, 0.12, 320)
  const renderer = new THREE.WebGLRenderer({
    canvas: document.querySelector('#game'),
    alpha: true,
    antialias: true,
  })
  const dome = createSkyDome(scene, renderer)
  const level = buildLevel(scene, course, course.art),
    theme = level.theme,
    cull = level.cull
  const { fog, light } = theme
  scene.fog = new THREE.Fog(fog.color, fog.near, fog.far)
  const sun = new THREE.DirectionalLight(light.sun.color, light.sun.intensity)
  sun.position.set(...light.sun.position)
  scene.add(
    sun,
    new THREE.HemisphereLight(light.sky.color, light.sky.ground, light.sky.intensity),
  )
  const snow = createSnow(scene, course)
  const weather = createWeather(scene, theme.weather)
  const rider = createRider(scene, loadout),
    ghost = createRider(scene, loadout, true)
  const normal = new THREE.Vector3()
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1, 20),
    new THREE.MeshBasicMaterial({
      color: theme.shadow.color,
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
    camera.aspect = innerWidth / innerHeight
    camera.fov = camera.aspect < 0.9 ? 70 : 58
    camera.updateProjectionMatrix()
    dome.paint(theme.sky, camera.fov, racePitch)
    ratio = Math.min(
      devicePixelRatio,
      2.5,
      Math.max(1, Math.sqrt(3600000 / (innerWidth * innerHeight))),
    )
    renderer.setPixelRatio(ratio)
    renderer.setSize(innerWidth, innerHeight, false)
    range = fog.far
    scene.fog.far = range
    slow = 0
  }
  resize()
  function adapt(dt) {
    slow = Math.min(120, Math.max(0, slow + (dt > 0.028 ? 1 : -0.5)))
    const reduced = fog.far * 0.7
    if (slow > 60 && range > reduced) {
      range = reduced
      scene.fog.far = range
    }
    if (slow < 10 && range < fog.far) {
      range = fog.far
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
      p.pitch ?? pitch * (p.grounded ? 1 : 0.2),
      -p.heading,
      0,
      'YXZ',
    )
    return model.update(p, cues, phase, dt)
  }
  const follow = new FollowCamera(course)
  const riderState = {}
  // dt is the frame time for pose animation. Leave it out to snap to a fresh pose.
  function draw(run, alpha, intro, cues = {}, dt = 0) {
    // Smoothed transform from the follow camera, everything else from the live state.
    const p = Object.assign(riderState, run.player, follow.sample(alpha))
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
    const echo = run.replay(alpha)
    ghost.root.visible = !!echo && Math.hypot(p.x - echo.x, p.z - echo.z) > 0.7
    if (echo) {
      // Ghosts store no air flag, so read it from the height above the snow.
      echo.grounded = echo.y - course.getTerrainHeight(echo.x, echo.z) < 0.08
      if (ghost.root.visible) pose(ghost, echo, {}, phase === 'push' ? 'push' : 'race', dt)
    }
    shadow.position.set(
      p.x - 0.38,
      course.getTerrainHeight(p.x - 0.38, p.z + 0.35) + 0.08,
      p.z + 0.35,
    )
    course.getTerrainNormal(p.x, p.z, normal)
    shadow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal)
    shadow.rotateZ(-0.68)
    if (intro) {
      // cues.orbit (seconds) sways the menu camera slowly round the rider.
      const o = cues.orbit ?? 0,
        sway = Math.sin(o * 0.21)
      camera.position.set(p.x + sway * 1.8, p.y + 3.5 + Math.sin(o * 0.13) * 0.25, p.z + (innerHeight < 730 ? 8.4 : 7.3))
      camera.rotation.set(innerHeight < 730 ? -0.316 : -0.292, sway * 0.2, 0, 'YXZ')
    } else {
      camera.position.set(p.cameraX, p.cameraY, p.cameraZ)
      camera.rotation.set(racePitch, 0, 0, 'XYZ')
    }
    cull(-p.z, range)
    dome.follow(camera)
    weather.update(camera, dt)
    for (const hook of hooks) hook({ camera, run, alpha, intro, dt, pose })
    renderer.render(scene, camera)
  }
  // Extra drawing that needs the frame's camera, such as other skiers.
  const hooks = []
  return { draw, snow, resize, adapt, follow, dress: rider.dress, scene, hooks }
}
