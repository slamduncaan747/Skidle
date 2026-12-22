// Arena: a multi-racer spectator mode for recording videos and for watching
// bots and RL policies race. Uses the game's own physics, level renderer,
// rider rig and snow, without changing any game file.
import { buildLevel } from '../../gfx/Level.mjs'
import { createSkyDome } from '../../gfx/Sky.mjs'
import { racePitch } from '../../view/FollowCamera.mjs'
import { createRider } from '../../view/Rider.mjs'
import { createSnow } from '../../view/Snow.mjs'
import { input } from '../../player/Input.mjs'
import { tick } from '../../race/Run.mjs'
import { readLoadout, normalizeLoadout } from '../../character/Loadout.mjs'
import { courseByName } from '../Courses.mjs'
import { outfitFor } from '../Personas.mjs'
import { Racer, botRacer, dailyField, entryPersona } from '../Field.mjs'
import { PolicyDriver, loadPolicy, policyLogits } from '../PolicyDriver.mjs'
import { SKI_ACTIONS, LOOK_AHEAD, LOOK_SIDE, LANE_AHEAD, OBS_NAMES } from '../Observation.mjs'
import { hashSeed, seededRandom } from '../Random.mjs'
import { createBroadcast, SHOT_KINDS } from './Broadcast.mjs'

const params = new URLSearchParams(location.search)
const today = new Date().toLocaleDateString('en-CA')
const arenaOptions = {
  course: params.get('course') ?? 'daily',
  bots: Math.max(0, Math.min(24, Number(params.get('bots') ?? 7))),
  seed: params.get('seed') ?? today,
  policies: (params.get('policy') ?? '').split(',').filter(Boolean),
  play: params.get('play') === '1',
  cam: params.get('cam') ?? 'auto',
  start: params.get('start') ?? 'mass',
  hud: params.get('hud') !== '0',
  slow: Number(params.get('slow') ?? 1),
  tags: params.get('tags') !== '0',
  brain: params.get('brain') === '1', // show what the RL racer sees and wants to do
  loop: params.get('loop') === '1', // restart a few seconds after everyone finishes
  focus: params.get('focus'), // 'rl': cameras start on the first RL racer
}
const RL_COLORS = [0x22d3ee, 0xf0abfc, 0xbef264, 0xfdba74]
const byId = (id) => document.getElementById(id)
const hex = (c) => '#' + c.toString(16).padStart(6, '0')
const middle = (d) => arenaCourse.center?.(d) ?? 0

const arenaCourse = courseByName(arenaOptions.course)
let fieldSeed = arenaOptions.seed

// ---- scene (mirrors src/view/World.mjs) --------------------------------------
const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(58, 1, 0.12, 360)
const renderer = new THREE.WebGLRenderer({ canvas: byId('game'), alpha: true, antialias: true })
const dome = createSkyDome(scene, renderer)
const level = buildLevel(scene, arenaCourse, arenaCourse.art)
const { fog, light } = level.theme
scene.fog = new THREE.Fog(fog.color, fog.near, Math.max(fog.far, 200))
const sun = new THREE.DirectionalLight(light.sun.color, light.sun.intensity)
sun.position.set(...light.sun.position)
scene.add(sun, new THREE.HemisphereLight(light.sky.color, light.sky.ground, light.sky.intensity))
const broadcast = createBroadcast(camera, arenaCourse)
function resizeArena() {
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  // The broadcast changes fov per shot; paint for the game's own framing.
  dome.paint(level.theme.sky, camera.aspect < 0.9 ? 70 : 58, racePitch)
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.setSize(innerWidth, innerHeight, false)
}
resizeArena()
addEventListener('resize', resizeArena)

// Pose a rider on the snow, as World.mjs does for the player.
const normal = new THREE.Vector3()
function poseRider(model, p, cues, phase, dt) {
  arenaCourse.getTerrainNormal(p.x, p.z, normal)
  const pitch = Math.atan2(normal.z * Math.cos(p.heading) - normal.x * Math.sin(p.heading), normal.y)
  model.root.position.set(p.x, p.y + 0.035, p.z)
  model.root.rotation.set(pitch * (p.grounded ? 1 : 0.2), -p.heading, 0, 'YXZ')
  model.update(p, cues, phase, dt)
}

// ---- racers ------------------------------------------------------------------
let playerLoadout = normalizeLoadout(null)
try {
  playerLoadout = readLoadout(localStorage)
} catch {}

// Which board entries race: the top of the board, or ?field=spread for a
// sample from first to last (a closer-looking race for the cameras).
function pickField(board, n) {
  if (params.get('field') !== 'spread' || board.length <= n) return board.slice(0, n)
  return Array.from({ length: n }, (_, k) => board[Math.round((k * (board.length - 1)) / Math.max(1, n - 1))])
}
let racers = []
let visuals = []
let humanIndex = -1
let loopAt = null
const controls = input(onKey)

async function loadPolicies() {
  const out = []
  for (const [i, path] of arenaOptions.policies.entries()) {
    try {
      let storage = null
      try {
        storage = localStorage
      } catch {}
      const policy = await loadPolicy(path, storage)
      const name = policy.meta?.name ?? (path.startsWith('local:') ? path.slice(6) : path.split('/').slice(-2, -1)[0]) ?? 'policy'
      out.push({ policy, name: 'RL ' + name, color: RL_COLORS[i % RL_COLORS.length] })
    } catch (err) {
      byId('shot').textContent = 'Could not load ' + path
      console.error(err)
    }
  }
  return out
}

function clearVisuals() {
  for (const v of visuals) {
    scene.remove(v.model.root, v.shadow)
    v.tag.remove()
    v.snow.reset()
  }
  visuals = []
}

function buildField(policies) {
  clearVisuals()
  racers = []
  const n = arenaOptions.bots + policies.length + (arenaOptions.play ? 1 : 0)
  // Mass start: spread across the 9 m between the start posts.
  const startX = (i) => (arenaOptions.start === 'mass' ? (i - (n - 1) / 2) * Math.min(1.5, 9 / Math.max(1, n - 1)) : 0)
  let slot = 0
  if (arenaOptions.play) {
    humanIndex = racers.length
    const you = { keys: () => controls.read(performance.now()), reset() {} }
    racers.push(new Racer(arenaCourse, you, { name: 'You', color: 0xff5315, kind: 'player', startX: startX(slot++), loadout: playerLoadout }))
  }
  for (const p of policies) {
    const driver = new PolicyDriver(arenaCourse, p.policy)
    const loadout = outfitFor(seededRandom(hashSeed(p.name)), p.color)
    racers.push(new Racer(arenaCourse, driver, { name: p.name, color: p.color, kind: 'rl', startX: startX(slot++), loadout }))
  }
  // The day's board for this course, as the game shows it: these riders and
  // their best runs (from a single file start they ski exactly those times).
  const board = arenaOptions.bots ? dailyField(arenaCourse, fieldSeed, { count: Math.max(30, arenaOptions.bots), ghosts: 0 }) : []
  for (const entry of pickField(board, arenaOptions.bots)) {
    const racer = botRacer(arenaCourse, entryPersona(entry), startX(slot++))
    racer.info.loadout = entry.loadout
    racers.push(racer)
  }
  racers.forEach((r, i) => {
    r.startFrame = arenaOptions.start === 'stagger' ? i * 120 : 0
    const model = createRider(scene, r.info.loadout ?? playerLoadout)
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(1, 16),
      new THREE.MeshBasicMaterial({ color: 0x426497, transparent: true, opacity: 0.3, depthWrite: false }),
    )
    shadow.scale.set(0.53, 1.36, 1)
    scene.add(shadow)
    const tag = document.createElement('div')
    tag.className = 'tag' + (r.info.kind === 'rl' ? ' rl' : '')
    tag.innerHTML = `<i style="background:${hex(r.info.color)}"></i><span></span><em></em>`
    byId('tags').append(tag)
    visuals.push({ model, shadow, tag, snow: createSnow(scene, arenaCourse), message: '', until: 0, cues: {}, pose: {} })
  })
  byId('course-name').textContent = arenaCourse.name
  byId('course-meta').textContent = `${arenaCourse.length} m · ${arenaCourse.gates.length} gates · ${racers.length} racers · ${fieldSeed}`
}

// ---- race state --------------------------------------------------------------
let frames = 0,
  acc = 0,
  last = performance.now(),
  countdown = 3.2,
  paused = false,
  timeScale = arenaOptions.slow,
  directorRand = seededRandom(1)

function restart() {
  racers.forEach((r) => r.restart(r.info.startX))
  racers.forEach((r) => (r.started = r.startFrame === 0))
  visuals.forEach((v) => v.snow.reset())
  frames = 0
  acc = 0
  countdown = 3.2
  directorRand = seededRandom(hashSeed(fieldSeed))
  // The director runs unless you are racing or picked a fixed camera.
  broadcast.auto = arenaOptions.cam === 'auto' && !arenaOptions.play
  broadcast.reset()
  const kind = SHOT_KINDS.includes(arenaOptions.cam) ? arenaOptions.cam : 'chase'
  const rl = racers.findIndex((r) => r.info.kind === 'rl')
  const first = arenaOptions.focus === 'rl' && rl >= 0 ? rl : Math.max(0, humanIndex)
  broadcast.cut(kind, first, broadcast.auto ? 5 : 999)
  loopAt = null
  byId('results').hidden = true
}

function stepRace() {
  if (racers.every((r) => r.run.done)) return
  frames++
  racers.forEach((r, i) => {
    if (frames < r.startFrame) return
    r.started = true
    const events = r.tick()
    const v = visuals[i],
      p = r.player
    if (events.spray) v.snow.emitSpray(...events.spray)
    for (const cue of ['rebound', 'boost', 'graze']) v.cues[cue] ||= events[cue]
    if (events.message && events.message !== 'Clean gate') {
      v.message = events.message
      v.until = frames + 75
    }
    v.snow.addTrail(p.x, p.z, p.heading, p.grounded, false, p.technique)
    v.snow.updateParticles(tick)
  })
}

function onKey(code) {
  if (code.startsWith('Digit')) {
    const i = Number(code.slice(5)) - 1
    if (racers[i]) broadcast.cut(broadcast.shot.kind === 'finish' ? 'chase' : broadcast.shot.kind, i, broadcast.auto ? 8 : 999)
  }
  if (code === 'Tab') broadcast.cut(broadcast.shot.kind, (broadcast.shot.focus + 1) % racers.length, broadcast.auto ? 8 : 999)
  if (code === 'KeyC') {
    broadcast.auto = false
    broadcast.cut(SHOT_KINDS[(SHOT_KINDS.indexOf(broadcast.shot.kind) + 1) % SHOT_KINDS.length], broadcast.shot.focus, 999)
  }
  if (code === 'KeyV') broadcast.auto = !broadcast.auto
  if (code === 'KeyR' || code === 'Enter') restart()
  if (code === 'KeyN') {
    fieldSeed = fieldSeed + '+'
    loadPolicies().then((p) => {
      buildField(p)
      restart()
    })
  }
  if (code === 'KeyH') document.body.classList.toggle('clean')
  if (code === 'KeyT') byId('tags').hidden = !byId('tags').hidden
  if (code === 'BracketLeft') timeScale = Math.max(0.125, timeScale / 2)
  if (code === 'BracketRight') timeScale = Math.min(4, timeScale * 2)
  if (code === 'KeyP' || code === 'Escape') paused = !paused
}

// ---- drawing -----------------------------------------------------------------
const projected = new THREE.Vector3()
function drawTags() {
  const focus = broadcast.shot.focus
  const placed = [] // screen boxes already used, to stack tags in a pack
  const nearestFirst = racers.map((r, i) => i).sort((a, b) => camera.position.distanceTo(visuals[a].model.root.position) - camera.position.distanceTo(visuals[b].model.root.position))
  nearestFirst.forEach((i) => {
    const r = racers[i]
    const v = visuals[i],
      p = r.player
    projected.set(p.x, p.y + 2.35, p.z).project(camera)
    const dist = camera.position.distanceTo(v.model.root.position)
    const visible = projected.z < 1 && dist < 110 && Math.abs(projected.x) < 1.1 && Math.abs(projected.y) < 1.1
    v.tag.style.display = visible ? '' : 'none'
    if (!visible) return
    const x = ((projected.x + 1) / 2) * innerWidth
    let y = ((1 - projected.y) / 2) * innerHeight
    const w = 30 + 7 * (r.info.name.length + (frames < v.until ? v.message.length : 0))
    while (placed.some((b) => Math.abs(b.x - x) < (b.w + w) / 2 && Math.abs(b.y - y) < 21)) y -= 21
    placed.push({ x, y, w })
    v.tag.style.left = x + 'px'
    v.tag.style.top = y + 'px'
    v.tag.style.opacity = String(Math.max(0.35, Math.min(1, 1.4 - dist / 80)))
    v.tag.classList.toggle('focus', i === focus)
    v.tag.children[1].textContent = r.info.name
    v.tag.children[2].textContent = frames < v.until ? v.message : r.run.done ? r.run.total.toFixed(2) + ' s' : ''
  })
}

function standingsRow(entry, rank, leader, focus) {
  const r = entry.r
  let gap
  if (r.run.done) gap = rank === 1 ? r.run.total.toFixed(2) : '+' + (r.run.total - leader.r.run.total).toFixed(2)
  else if (!r.started) gap = 'start'
  else if (rank === 1 || leader.r.run.done) gap = Math.round(r.player.speed * 2.236936) + ' mph'
  else gap = '+' + (Math.max(0, leader.d - entry.d) / Math.max(5, r.player.speed)).toFixed(2)
  const misses = r.run.penalty ? ` <small>·${r.run.penalty / 2}✕</small>` : ''
  return `<li class="${entry.i === focus ? 'focus' : ''} ${r.run.done ? 'done' : ''}"><small>${rank}</small><i style="background:${hex(r.info.color)}"></i><span>${r.info.name}${misses}</span><b>${gap}</b></li>`
}

// ---- brain panel (?brain=1): the RL racer's inputs and action choice -----------
// Left: a top-down sketch of what the observation holds (the 4x5 grid of rough
// snow ahead, where the lane goes next). Right: the policy's probability for
// each of its nine actions, steer x stance.
let brainEl = null
function drawBrain() {
  const i = racers.findIndex((r) => r.info.kind === 'rl')
  if (i < 0) return
  if (!brainEl) {
    brainEl = document.createElement('div')
    brainEl.id = 'brain'
    brainEl.innerHTML = `<h3>Inside the AI</h3><div class="cols"><svg viewBox="-12 -48 24 52"></svg><div class="acts"></div></div><p></p>`
    byId('ui').append(brainEl)
  }
  const r = racers[i]
  const driver = r.driver
  const obs = driver.obs
  const logits = policyLogits(driver.policy, obs)
  const top = Math.max(...logits)
  const w = logits.map((l) => Math.exp(l - top))
  const sum = w.reduce((a, b) => a + b, 0)
  const prob = w.map((v) => v / sum)
  const at = (name) => obs[OBS_INDEX[name]]
  // Grid cells: rough or powder ahead lights up.
  let svg = ''
  for (const a of LOOK_AHEAD)
    for (const sd of LOOK_SIDE) {
      const rough = at(`rough_${a}_${sd}`) > 0.5
      svg += `<rect x="${sd / 1.2 - 1.6}" y="${-a - 1.6}" width="3.2" height="3.2" rx=".6" class="${rough ? 'rough' : 'clear'}"/>`
    }
  const lane = LANE_AHEAD.map((a) => `${(at('lane_dx_' + a) * 15) / 1.2},${-a}`)
  svg += `<polyline points="0,0 ${lane.join(' ')}" class="lane"/><circle r="1.4" class="me"/>`
  brainEl.querySelector('svg').innerHTML = svg
  brainEl.querySelector('.acts').innerHTML = ['glide', 'tuck', 'brake']
    .map(
      (stance) =>
        `<div><small>${stance}</small>` +
        [-1, 0, 1]
          .map((steer) => {
            const k = SKI_ACTIONS.findIndex((a) => a.stance === stance && a.steer === steer)
            return `<b style="--p:${prob[k].toFixed(3)}" class="${k === driver.action ? 'on' : ''}">${steer < 0 ? '◀' : steer > 0 ? '▶' : '▲'}</b>`
          })
          .join('') +
        '</div>',
    )
    .join('')
  brainEl.querySelector('p').textContent = `${Math.round(r.player.speed * 2.236936)} mph · ${obs.length} inputs · 20 decisions/s`
}
const OBS_INDEX = Object.fromEntries(OBS_NAMES.map((n, k) => [n, k]))

let uiTimer = 0
function drawUi(dt) {
  uiTimer -= dt
  if (uiTimer > 0) return
  uiTimer = 0.1
  if (arenaOptions.brain) drawBrain()
  const order = broadcast.order(racers)
  const leader = order[0]
  byId('standings').innerHTML = order.slice(0, 12).map((e, k) => standingsRow(e, k + 1, leader, broadcast.shot.focus)).join('')
  const f = racers[broadcast.shot.focus]
  byId('shot').textContent = (broadcast.auto ? 'Director · ' : '') + broadcast.shot.kind + ' · ' + f.info.name
  byId('clock').innerHTML = (frames * tick).toFixed(2) + `<small>${Math.round(f.player.speed * 2.236936)} mph · ${f.run.passed}/${arenaCourse.gates.length} gates</small>`
  byId('countdown').textContent = countdown > 0.2 ? String(Math.ceil(countdown - 0.2)) : countdown > -0.6 ? 'GO' : ''
  if (racers.every((r) => r.run.done) && byId('results').hidden) {
    byId('results').hidden = false
    byId('results').innerHTML =
      `<h2>${arenaCourse.name}</h2>` +
      order
        .map(
          (e, k) =>
            `<div><small>${k + 1}</small><span>${e.r.info.name}${e.r.info.kind === 'rl' ? ' <small>RL</small>' : ''}</span><span>${e.r.run.total.toFixed(2)} s</span><small>${e.r.run.penalty / 2} missed</small></div>`,
        )
        .join('') +
      '<small>R restart · N new field</small>'
    if (arenaOptions.loop) loopAt = performance.now() + 5000
  }
  if (loopAt && performance.now() > loopAt) restart()
}

function frame(now) {
  requestAnimationFrame(frame)
  const dt = Math.min(0.1, (now - last) / 1000)
  last = now
  if (!paused) {
    if (countdown > -1) countdown -= dt
    if (countdown <= 0) {
      acc += dt * timeScale
      while (acc >= tick) {
        acc -= tick
        stepRace()
      }
    }
  }
  if (broadcast.auto) broadcast.direct(racers, directorRand, arenaOptions.play ? humanIndex : -1)
  const near = broadcast.frame(racers, dt)
  racers.forEach((r, i) => {
    const v = visuals[i],
      p = r.player
    const phase = r.run.done ? 'finish' : !r.started || countdown > 0 ? 'ready' : r.run.frames < 45 ? 'push' : 'race'
    poseRider(v.model, p, v.cues, phase, dt)
    v.cues = {}
    v.shadow.position.set(p.x - 0.38, arenaCourse.getTerrainHeight(p.x - 0.38, p.z + 0.35) + 0.08, p.z + 0.35)
    arenaCourse.getTerrainNormal(p.x, p.z, normal)
    v.shadow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal)
    v.shadow.rotateZ(-0.68)
  })
  level.cull(near, 260)
  dome.follow(camera)
  renderer.render(scene, camera)
  drawTags()
  drawUi(dt)
}

if (!arenaOptions.hud) document.body.classList.add('clean')
loadPolicies().then((policies) => {
  buildField(policies)
  restart()
  requestAnimationFrame(frame)
})
