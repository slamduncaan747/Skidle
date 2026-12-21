// The daily reel: every player's best run of the day replayed at once on the
// day's course. Driven frame by frame by pipeline/render.mjs, which calls
// window.reel.init(config) once, then window.reel.frame(i) before each
// screenshot. Everything is deterministic: same data, same video.
import { buildLevel } from '../../src/gfx/Level.mjs'
import { paintSky } from '../../src/gfx/Sky.mjs'
import { createWeather } from '../../src/view/Weather.mjs'
import { dailyCourse, GAME_NAME, hashText, dailyRandom } from '../../src/daily/Daily.mjs'
import { Run } from '../../src/race/Run.mjs'
import { inputCursor } from '../../src/race/Inputs.mjs'
import { createCrowd, JACKET_COLORS, MEDAL_COLORS } from './crowd.mjs'

const $ = (id) => document.getElementById(id)
const fmt = (n) => n.toLocaleString('en-US')
const secs = (ms) => (ms / 1000).toFixed(2) + ' s'
const smooth = (t) => t * t * (3 - 2 * t)
const clamp01 = (t) => Math.max(0, Math.min(1, t))
const medal = (rank) => `<span class="medal m${rank}">${rank}</span>`

let S

function init(cfg) {
  const course = dailyCourse(cfg.dateKey)
  const fps = cfg.fps || 30,
    speed = cfg.speed || 1
  const cast = cfg.cast || []
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(64, innerWidth / innerHeight, 0.5, 700)
  const renderer = new THREE.WebGLRenderer({
    canvas: $('game'),
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
  })
  // The admin page asks for 2, so a 540×960 frame renders at 1080×1920.
  renderer.setPixelRatio(cfg.pixelRatio || devicePixelRatio)
  renderer.setSize(innerWidth, innerHeight, false)
  // The track's own look: sky, light and fog. The reel camera sits higher
  // and further back than the game's, so the fog starts a little later.
  const before = new Set(scene.children)
  const { theme, cull } = buildLevel(scene, course, course.art)
  // The scenery chunks, for checking the camera can see the pack.
  const scenery = scene.children.filter((c) => !before.has(c))
  const { fog, light } = theme
  scene.fog = new THREE.Fog(fog.color, fog.near * 1.4, fog.far * 1.35)
  const sun = new THREE.DirectionalLight(light.sun.color, light.sun.intensity)
  sun.position.set(...light.sun.position)
  scene.add(sun, new THREE.HemisphereLight(light.sky.color, light.sky.ground, light.sky.intensity))
  paintSky($('sky'), theme.sky)
  // Night skies get light titles. The class sits on #hud so the in-browser
  // export, which copies #hud, keeps it.
  $('hud').classList.toggle('dark', luminance(theme.sky.stops[0][1]) < 0.3)
  const crowd = createCrowd(scene, course, cast.length)
  // Falling snow or a blizzard, if the track's theme has weather.
  const weather = createWeather(scene, theme.weather)

  // Ski lines accumulate on the snow as the pack passes.
  const avgFrames = cast.reduce((s, c) => s + c.frames, 0) / Math.max(1, cast.length)
  const budget = 260000
  const trailEvery = Math.max(3, Math.ceil((cast.length * avgFrames) / budget))
  const trailPos = new Float32Array((budget + cast.length + 10) * 6)
  const trailGeo = new THREE.BufferGeometry()
  trailGeo.setAttribute(
    'position',
    new THREE.BufferAttribute(trailPos, 3).setUsage(THREE.DynamicDrawUsage),
  )
  trailGeo.setDrawRange(0, 0)
  const trails = new THREE.LineSegments(
    trailGeo,
    new THREE.LineBasicMaterial({
      color: 0x4a6f9e,
      transparent: true,
      opacity: Math.max(0.05, Math.min(0.4, 1.8 / Math.sqrt(cast.length || 1))),
      depthWrite: false,
    }),
  )
  trails.frustumCulled = false
  scene.add(trails)

  // Bursts for missed gates (red), tree hits (green) and rock strikes (grey).
  const MAX_P = 2400
  const pPos = new Float32Array(MAX_P * 3).fill(-9999),
    pCol = new Float32Array(MAX_P * 3),
    pVel = new Float32Array(MAX_P * 3),
    pLife = new Float32Array(MAX_P)
  const pGeo = new THREE.BufferGeometry()
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3))
  pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3))
  const particles = new THREE.Points(
    pGeo,
    new THREE.PointsMaterial({ size: 0.32, vertexColors: true, transparent: true, opacity: 0.9 }),
  )
  particles.frustumCulled = false
  scene.add(particles)

  const rand = dailyRandom(hashText(cfg.dateKey + ':reel'))
  // Every run starts on the same spot. For the opening shot the field lines
  // up in a corral behind the gate, fastest at the front, and funnels into
  // its real lines over the first seconds of the race.
  const perRow = Math.max(6, Math.min(44, Math.ceil(Math.sqrt(cast.length * 2.5))))
  const spacing = Math.min(1.35, 34 / perRow)
  const corralDepth = 2 + Math.ceil(cast.length / perRow) * 1.7
  const sims = cast.map((c, i) => {
    const row = Math.floor(i / perRow),
      col = i % perRow
    const corral = {
      x: (col - (Math.min(perRow, cast.length) - 1) / 2 + (row % 2) * 0.5) * spacing,
      z: 2.5 + row * 1.7,
    }
    const color = i < 3 ? MEDAL_COLORS[i] : JACKET_COLORS[hashText(c.id || c.alias) % JACKET_COLORS.length]
    crowd.setColor(i, color)
    return {
      c,
      run: new Run(course),
      cursor: inputCursor(c.inputs),
      trail: null,
      gatesSeen: 0,
      finishedAt: null,
      broken: false,
      corral,
    }
  })

  // Timeline: intro, race until most of the field is home, results card.
  const crossing = cast.map((c) => c.frames).sort((a, b) => a - b)
  const cutoff = crossing.length ? crossing[Math.min(crossing.length - 1, Math.floor(0.92 * crossing.length))] : 600
  const raceTicks = Math.min(Math.round((cfg.maxRaceSeconds || 80) * 60), cutoff + 75)
  const intro = cfg.introSeconds ?? 2.6,
    outro = cfg.outroSeconds ?? 5.5
  const raceSeconds = raceTicks / 60 / speed
  const totalFrames = Math.ceil((intro + raceSeconds + outro) * fps)

  // Static HUD text.
  const date = new Date(cfg.dateKey + 'T12:00:00Z').toLocaleDateString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC',
  })
  $('brandTitle').innerHTML = `${(cfg.brand || GAME_NAME).toUpperCase()}<span>.</span> #${course.day}`
  $('brandSub').textContent = `${date} · ${course.name} · ${fmt(cast.length)} ${cast.length === 1 ? 'skier' : 'skiers'}`
  $('introA').textContent = cast.length === 1 ? 'One skier.' : `${fmt(cast.length)} skiers.`
  $('introB').textContent = course.name + '.'
  $('synthetic').hidden = !cfg.synthetic
  buildOutro(cfg, course, cast)

  const labels = $('labels')
  // Gate labels sit over the ring nearest the main line. Tight gates fly red.
  const gateStats = course.gates.map((g) => {
    const el = document.createElement('div')
    el.className = 'gate abs ' + (g.r < 4 ? 'red' : 'blue')
    labels.append(el)
    return { g, el, passed: 0, missed: 0 }
  })
  // Shortcut labels count, live, how much of the field took each branch.
  const laneStats = course.lanes.slice(1).map((l) => {
    const el = document.createElement('div')
    el.className = 'lane abs'
    labels.append(el)
    return { l, el, d: Math.min(l.to - 10, l.from + 35) }
  })
  const tags = sims.slice(0, 3).map((s, i) => {
    const el = document.createElement('div')
    el.className = 'tag abs'
    el.innerHTML = medal(i + 1) + s.c.alias
    labels.append(el)
    return { sim: s, el }
  })

  S = {
    cfg, course, fps, speed, scene, camera, renderer, cull, crowd, sims, rand, scenery, weather,
    raycaster: new THREE.Raycaster(), lift: 0,
    trailGeo, trailPos, trailEvery, trailCount: 0, trailUploaded: 0, budget,
    pPos, pCol, pVel, pLife, pGeo, pCursor: 0,
    raceTicks, intro, outro, raceSeconds, totalFrames, gateStats, laneStats, tags,
    tick: 0, focusD: -corralDepth * 0.45, focusX: 0, slope: 0, podium: [], corralDepth,
  }
  return { totalFrames, raceSeconds, fps, trailEvery, players: cast.length }
}

function buildOutro(cfg, course, cast) {
  const stats = cfg.stats || {}
  $('outroSub').textContent = 'Today on ' + course.name
  $('outroTitle').innerHTML = `${(cfg.brand || GAME_NAME).toUpperCase()}<span>.</span> #${course.day}`
  $('results').innerHTML = cast.length
    ? cast
        .slice(0, 5)
        .map(
          (c) =>
            `<div class="row">${c.rank <= 3 ? medal(c.rank) : `<span class="medal" style="background:#e3f3ff">${c.rank}</span>`}<span class="alias">${c.alias}</span><b>${secs(c.totalMs)}</b></div>`,
        )
        .join('')
    : '<div class="row">Fresh powder. Be the first down.</div>'
  const facts = []
  if (stats.medianMs) facts.push(['Median', secs(stats.medianMs)])
  if (stats.cleanPct != null && cast.length)
    facts.push([course.gates.length ? 'Clean runs' : 'No crashes', Math.round(stats.cleanPct) + '%'])
  // Third card: the busiest shortcut, else the hardest gate or section, else top speed.
  const line = stats.lines?.length ? stats.lines.reduce((a, b) => (b.pct > a.pct ? b : a)) : null
  if (line?.players && cast.length > 1) facts.push([`Took ${line.name}`, Math.round(line.pct) + '%'])
  else if (stats.hardestGate)
    facts.push([`Gate ${stats.hardestGate.gate} missed`, Math.round(stats.hardestGate.missPct) + '%'])
  else if (stats.hardestZone) facts.push([`Crashed in ${stats.hardestZone.zone}`, Math.round(stats.hardestZone.pct) + '%'])
  else if (stats.topSpeedMph) facts.push(['Top speed', stats.topSpeedMph + ' mph'])
  $('facts').innerHTML = facts.map(([k, v]) => `<div><div class="caps">${k}</div>${v}</div>`).join('')
  $('facts').hidden = !facts.length
  $('cta').textContent = cfg.cta || 'Your turn · link in bio'
  $('outroFoot').textContent = cfg.footer || 'A new mountain every day'
}

function burst(x, y, z, rgb, count) {
  for (let k = 0; k < count; k++) {
    const i = S.pCursor
    S.pCursor = (S.pCursor + 1) % S.pLife.length
    S.pPos.set([x, y + 0.6, z], i * 3)
    S.pCol.set(rgb, i * 3)
    S.pVel.set(
      [(S.rand() - 0.5) * 5, 2 + S.rand() * 4, (S.rand() - 0.5) * 5],
      i * 3,
    )
    S.pLife[i] = 0.6 + S.rand() * 0.5
  }
}

function addTrail(sim) {
  const p = sim.run.player
  const y = S.course.getTerrainHeight(p.x, p.z) + 0.07
  if (sim.trail && p.grounded && S.trailCount < S.budget) {
    S.trailPos.set([sim.trail[0], sim.trail[1], sim.trail[2], p.x, y, p.z], S.trailCount * 6)
    S.trailCount++
  }
  sim.trail = p.grounded ? [p.x, y, p.z] : null
}

// Advance every replay to the race tick for this video frame.
function stepRace(target) {
  for (const sim of S.sims) {
    const run = sim.run
    while (!run.done && !sim.broken && run.frames < target) {
      const keys = sim.cursor.next()
      if (!keys) {
        sim.broken = true
        break
      }
      const ev = run.advance(keys)
      const p = run.player
      if (ev.graze)
        burst(p.x, p.y, p.z, ev.message === 'Rock strike' ? [0.62, 0.64, 0.68] : [0.13, 0.55, 0.3], 10)
      if (ev.message?.includes('Bonus')) burst(p.x, p.y, p.z, [1, 0.76, 0.1], 10)
      if (run.gateLog.length > sim.gatesSeen) {
        const gs = S.gateStats[sim.gatesSeen]
        if (run.gateLog[sim.gatesSeen]) gs.passed++
        else {
          gs.missed++
          burst(p.x, p.y, p.z, [1, 0.19, 0.24], 8)
        }
        sim.gatesSeen = run.gateLog.length
      }
      if (run.frames % S.trailEvery === 0) addTrail(sim)
    }
    if (run.done && sim.finishedAt == null) {
      sim.finishedAt = run.frames
      if (sim.c.rank <= 3) S.podium.push(sim.c)
    }
  }
  S.tick = target
}

// Finished skiers glide on past the line and fade out after two seconds.
const FUNNEL_SECONDS = 2.4
function displayPose(sim) {
  const p = sim.run.player
  if (sim.finishedAt == null) {
    const f = 1 - smooth(clamp01(S.tick / 60 / FUNNEL_SECONDS))
    if (f <= 0) return p
    const x = p.x + sim.corral.x * f,
      z = p.z + sim.corral.z * f
    return { ...p, x, z, y: S.course.getTerrainHeight(x, z) }
  }
  const t = (S.tick - sim.finishedAt) / 60
  if (t > 2.2) return null
  const glide = (p.speed * (1 - Math.exp(-1.3 * t))) / 1.3
  const x = p.x + Math.sin(p.velAngle) * glide,
    z = p.z - Math.cos(p.velAngle) * glide
  return { ...p, x, z, y: S.course.getTerrainHeight(x, z), crouch: Math.max(0, p.crouch - t), grounded: true }
}

function updateParticles(dt) {
  const { pPos, pVel, pLife } = S
  for (let i = 0; i < pLife.length; i++) {
    if (pLife[i] <= 0) continue
    pLife[i] -= dt
    pVel[i * 3 + 1] -= 9.8 * dt
    for (let k = 0; k < 3; k++) pPos[i * 3 + k] += pVel[i * 3 + k] * dt
    if (pLife[i] <= 0) pPos[i * 3 + 1] = -9999
  }
  S.pGeo.attributes.position.needsUpdate = true
  S.pGeo.attributes.color.needsUpdate = true
}

function quantile(values, q) {
  if (!values.length) return null
  values.sort((a, b) => a - b)
  return values[Math.min(values.length - 1, Math.floor(q * values.length))]
}

function placeCamera(dt, introT) {
  const { course, camera } = S
  const active = [],
    near = []
  for (const sim of S.sims)
    if (sim.finishedAt == null && !sim.broken) {
      const p = sim.run.player
      active.push(-p.z)
      // Skiers around the focus decide which lane the camera rides.
      if (Math.abs(-p.z - S.focusD) < 35) near.push(p.x)
    }
  // Frame the front half of the pack; once it is nearly home, the finish.
  let target = active.length ? quantile(active, 0.62) : course.length + 20
  if (S.tick < FUNNEL_SECONDS * 60) target -= S.corralDepth * 0.45 * (1 - S.tick / 60 / FUNNEL_SECONDS)
  if (active.length < Math.max(2, S.sims.length * 0.04)) target = course.length + 10
  target = Math.min(target, course.length + 25)
  const k = 1 - Math.exp(-dt * 2.2)
  S.focusD += (target - S.focusD) * k
  // Lateral focus: where the skiers around the focus are. When the field
  // splits between lanes this follows the busier one. The camera looks along
  // that lane's local direction.
  const fd0 = S.focusD
  const tx = near.length ? quantile(near, 0.5) : course.center(fd0)
  S.focusX += (tx - S.focusX) * (1 - Math.exp(-dt * 2))
  const lane = course.laneAt(S.focusX, fd0).lane
  const slope = (course.laneX(lane, fd0 + 12) - course.laneX(lane, fd0 - 12)) / 24
  S.slope += (slope - S.slope) * (1 - Math.exp(-dt * 1.5))
  // Intro: a high establishing shot that settles into the chase position.
  const e = smooth(clamp01(introT))
  // On hairpins the lane runs across the hill; swinging the camera fully
  // sideways would put it in the forest.
  const side = Math.max(-0.6, Math.min(0.6, S.slope))
  const back = 44 - 18 * e,
    up = 30 - 14 * e,
    ahead = 14 + 10 * e
  const fd = S.focusD,
    fx = S.focusX
  const camZ = -(fd - back),
    camX = fx - side * back
  const lookX = fx + side * ahead,
    lookZ = -(fd + ahead)
  // Stay above any ridge between the camera and the pack.
  let ground = -Infinity
  for (const t of [0, 0.25, 0.5, 0.75])
    ground = Math.max(ground, course.getTerrainHeight(camX + (fx - camX) * t, camZ + (-fd - camZ) * t))
  // If trees or a cliff stand between the chase position and the pack, ease
  // up towards an overhead shot until the view is clear: up fast, down slowly.
  S.cull(fd, 340)
  const chase = new THREE.Vector3(camX, ground + up, camZ)
  const focus = new THREE.Vector3(fx, course.getTerrainHeight(fx, -fd) + 1.2, -fd)
  const above = new THREE.Vector3(fx - side * 8, focus.y + 62, -(fd - 9))
  let want = 1
  for (const k of [0, 0.25, 0.5, 0.75])
    if (clearView(chase.clone().lerp(above, k), focus)) {
      want = k
      break
    }
  S.lift += (want - S.lift) * (1 - Math.exp(-dt * (want > S.lift ? 5 : 0.7)))
  camera.position.copy(chase).lerp(above, S.lift)
  camera.lookAt(lookX, course.getTerrainHeight(lookX, lookZ) + 1, lookZ)
}

// True when nothing in the scenery blocks the lines from the camera to the
// focus and to points either side of it. Hits close to the pack (its own
// trees and rocks) do not count.
function clearView(from, focus) {
  const visible = S.scenery.filter((g) => g.visible)
  for (const dx of [0, -5, 5]) {
    const to = new THREE.Vector3(focus.x + dx, focus.y, focus.z)
    const dir = to.sub(from)
    const length = dir.length()
    S.raycaster.set(from, dir.normalize())
    S.raycaster.far = length * 0.8
    if (S.raycaster.intersectObjects(visible, true).length) return false
  }
  return true
}

function project(x, y, z, el) {
  const v = new THREE.Vector3(x, y, z).project(S.camera)
  const visible = v.z < 1 && Math.abs(v.x) < 1.05 && v.y > -1 && v.y < 0.72
  el.hidden = !visible
  if (visible)
    el.style.transform = `translate(${((v.x + 1) / 2) * innerWidth}px, ${((1 - v.y) / 2) * innerHeight}px) translate(-50%, -100%)`
  return visible
}

function updateHud(tau) {
  const { intro, raceSeconds } = S
  const inIntro = tau < intro,
    inOutro = tau >= intro + raceSeconds
  $('intro').hidden = !inIntro
  if (inIntro) {
    const fadeOut = 1 - clamp01((tau - (intro - 0.35)) / 0.35)
    $('introA').style.opacity = $('introB').style.opacity = clamp01(tau / 0.3) * clamp01((intro - 0.75 - tau) / 0.3)
    $('introB').style.transform = `translateY(${(1 - smooth(clamp01((tau - 0.35) / 0.4))) * 14}px)`
    $('go').style.opacity = clamp01((tau - (intro - 0.8)) / 0.12) * fadeOut
    $('go').style.transform = `scale(${0.7 + 0.3 * smooth(clamp01((tau - (intro - 0.8)) / 0.25))})`
  }
  $('clock').hidden = inIntro || inOutro
  const t = S.tick / 60
  $('clock').textContent = t >= 60 ? `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}` : t.toFixed(2)
  const finished = S.sims.filter((s) => s.finishedAt != null).length
  $('ticker').textContent = inIntro
    ? 'Every run from today, at once'
    : `${fmt(S.sims.length - finished)} on course · ${fmt(finished)} finished`
  $('ticker').hidden = inOutro
  $('podium').innerHTML = S.podium
    .slice()
    .sort((a, b) => a.rank - b.rank)
    .map((c) => `<div class="row">${medal(c.rank)}${c.alias}<b>${secs(c.totalMs)}</b></div>`)
    .join('')
  $('podium').hidden = inOutro
  const o = clamp01((tau - (intro + raceSeconds)) / 0.45)
  $('outro').hidden = o <= 0
  $('outro').style.opacity = o
  $('outro').querySelector('article').style.transform = `translateY(${(1 - smooth(o)) * 30}px)`
  $('labels').hidden = inIntro || inOutro
  if (inIntro || inOutro) return
  for (const gs of S.gateStats) {
    const n = gs.passed + gs.missed
    if (n < Math.min(5, S.sims.length) || Math.abs(-gs.g.z - S.focusD) > 140) {
      gs.el.hidden = true
      continue
    }
    gs.el.textContent = `${Math.round((100 * gs.missed) / n)}% missed`
    const h = S.course.getTerrainHeight(gs.g.x, gs.g.z)
    project(gs.g.x, h + 4.4, gs.g.z, gs.el)
  }
  for (const ls of S.laneStats) {
    let reached = 0,
      took = 0
    for (const sim of S.sims) {
      if (-sim.run.player.z < ls.l.from + 25 && sim.finishedAt == null) continue
      reached++
      if (sim.run.lanes.has(ls.l.id)) took++
    }
    if (reached < Math.min(5, S.sims.length) || Math.abs(ls.d - S.focusD) > 160) {
      ls.el.hidden = true
      continue
    }
    ls.el.textContent = `${ls.l.name} · ${Math.round((100 * took) / reached)}%`
    const x = S.course.laneX(ls.l, ls.d)
    project(x, S.course.getTerrainHeight(x, -ls.d) + 6, -ls.d, ls.el)
  }
  for (const { sim, el } of S.tags) {
    const pose = displayPose(sim)
    if (!pose) el.hidden = true
    else project(pose.x, pose.y + 2.5, pose.z, el)
  }
}

function frame(i) {
  const tau = i / S.fps,
    dt = 1 / S.fps
  const raceT = Math.max(0, Math.min(S.raceSeconds, tau - S.intro)) * S.speed
  stepRace(Math.min(S.raceTicks, Math.floor(raceT * 60 + 1e-6)))
  S.sims.forEach((sim, k) => {
    const pose = displayPose(sim)
    if (pose && !sim.broken) S.crowd.pose(k, pose, k < 3 ? 1.12 : 1)
    else S.crowd.hide(k)
  })
  S.crowd.commit()
  // Upload only the segments added since the last frame.
  const attr = S.trailGeo.attributes.position
  if (S.trailCount > S.trailUploaded) {
    attr.updateRange.offset = S.trailUploaded * 6
    attr.updateRange.count = (S.trailCount - S.trailUploaded) * 6
    attr.needsUpdate = true
    S.trailUploaded = S.trailCount
  }
  S.trailGeo.setDrawRange(0, S.trailCount * 2)
  updateParticles(dt * S.speed)
  placeCamera(dt, tau / S.intro)
  S.weather.update(S.camera, dt)
  S.renderer.render(S.scene, S.camera)
  updateHud(tau)
  return { done: i >= S.totalFrames - 1 }
}

function luminance(hex) {
  const n = parseInt(String(hex).replace('#', ''), 16)
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255
}

window.reel = { init, frame }
window.reelReady = true
