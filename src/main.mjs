import { createEdgeAudio } from './view/EdgeAudio.mjs'
import { cometPass } from './levels/Comet.mjs'
import { sunridge } from './levels/Sunridge.mjs'
import { trackById } from './tracks/Daily.mjs'
import { tracks, difficulty, medalFor, medalNames } from './tracks/Tracks.mjs'
import { dailyCourse } from './daily/Daily.mjs'
import { shareText } from './daily/Share.mjs'
import { createTelemetry } from './net/Telemetry.mjs'
import { Run, tick } from './race/Run.mjs'
import { input } from './player/Input.mjs'
import { world } from './view/World.mjs'
import { readLoadout, writeLoadout } from './character/Loadout.mjs'
import { createLocker } from './view/Locker.mjs'
import { createRivals } from './opponents/Rivals.mjs'
import { rivalsMode, rivalsLabel, nextRivalsMode, saveRivalsMode } from './opponents/Settings.mjs'

const $ = (id) => document.getElementById(id)
const edgeAudio = createEdgeAudio($('sound'))
// #daily (default), #comet, #full, #sprint, or #track/<id>[/mirror] to practise.
const [route = 'daily', trackId, flip] = location.hash
  .slice(1)
  .split('/')
  .map((v) => v || undefined)
const sprint = route === 'sprint',
  arcade = route === 'comet'
// Today's track from the rotation, tagged with its date for the leaderboard.
const today = dailyCourse()
const course =
  route === 'track'
    ? trackById(trackId, flip === 'mirror') ?? today
    : arcade
      ? cometPass()
      : route === 'full' || sprint
        ? sunridge(sprint)
        : today
const track = !!course.lanes
// Only today's daily track is submitted, ranked and shared; practice routes
// stay on the device.
const ranked = course === today
const telemetry = createTelemetry()
let standing
const key = 'skiddle.v3.surf.' + (course.recordKey ?? course.name)
const target = arcade ? ' arches' : ' gates'
$('dailyName').textContent = 'Today  ·  ' + today.name
$('dailyInfo').textContent = today.tagline
// Every track, easiest first, marked with its piste colour and your best medal.
function savedMedal(def) {
  let medal = null
  for (const side of ['', '.mirror'])
    try {
      const saved = JSON.parse(localStorage.getItem('skiddle.v3.surf.track.v4.' + def.id + side))
      const m = saved && medalFor(def, saved.total)
      if (m && (!medal || medalNames.indexOf(m) < medalNames.indexOf(medal))) medal = m
    } catch {}
  return medal
}
for (const def of tracks) {
  if (def.suite === 'expert' && !$('expertSuite')) {
    const h = document.createElement('div')
    h.id = 'expertSuite'
    h.className = 'suite'
    h.textContent = 'Expert suite  ·  no walls, only rough'
    $('routes').append(h)
  }
  const b = document.createElement('button'),
    [label, color] = difficulty[def.rating]
  b.id = 't-' + def.id
  b.innerHTML = '<i></i><b></b><small></small>'
  b.querySelector('i').style.background = color
  b.querySelector('i').className = ['circle', '', '', 'diamond', 'diamond double', 'diamond double extreme'][def.rating]
  b.querySelector('b').textContent = def.level + '  ' + def.name
  const medal = savedMedal(def)
  b.querySelector('small').textContent = (medal ? medal + '  ·  ' : '') + label
  if (medal) b.dataset.medal = medal.toLowerCase()
  b.onclick = () => (location.hash = 'track/' + def.id)
  $('routes').append(b)
}
let best,
  storage = null
try {
  storage = localStorage
} catch {}
const loadout = storage ? readLoadout(storage) : readLoadout({ getItem: () => null })
try {
  best = JSON.parse(localStorage.getItem(key))
} catch {}
let run = new Run(course, best),
  state = 'menu',
  last,
  acc = 0,
  until = 0,
  finishedAt = 0
let view
try {
  view = world(course, loadout)
} catch (err) {
  $('menu').textContent =
    'Unable to load the slope. Open in a browser with WebGL enabled.'
  throw err
}
const rivals = createRivals(course, view)
const controls = input((code) => {
  if (code === 'KeyR') start()
  if (code === 'Enter' && state !== 'running')
    state === 'paused' ? resume() : start()
  if (['Escape', 'KeyP'].includes(code))
    state === 'running' ? pause() : resume()
})
function show(next) {
  state = next
  edgeAudio.play(next === 'running')
  controls.clear()
  document.activeElement?.blur()
  $('hud').hidden = state !== 'running'
  $('menu').hidden = state !== 'menu'
  $('overlay').hidden = !['paused', 'finished'].includes(state)
  $('help').hidden = !$('overlay').hidden
  if (next === 'menu') acc = 0
  last = performance.now()
}
function menu() {
  abandon()
  show('menu')
  locker(false)
  run = new Run(course, best)
  rivals.menu(best)
  for (const def of tracks)
    $('t-' + def.id).setAttribute('aria-pressed', route === 'track' && course.id === def.id)
  $('daily').setAttribute('aria-pressed', course === today)
  $('best').textContent =
    (track && course !== today ? course.name + '   ·   ' : '') +
    (best
      ? 'Best  ' + best.total.toFixed(2) + ' s   ·   Ghost on'
      : course.gates.length
        ? course.gates.length + target + '   ·   +2 s per miss'
        : 'Fastest line wins') +
    (course.def?.medals ? '\nGold ' + course.def.medals[0] + ' s   ·   Silver ' + course.def.medals[1] + ' s   ·   Bronze ' + course.def.medals[2] + ' s' : '')
  view.snow.reset()
  view.follow.reset(run.player)
  view.draw(run, 0, true)
}
// Players restart a lot; where they bail out is worth knowing.
function abandon() {
  if (!ranked || state === 'menu' || !run.frames || run.done) return
  telemetry.track('abandon', {
    course: course.courseId,
    frames: run.frames,
    distance: Math.round(-run.player.z),
    penalty: run.penalty,
  })
}
function attempt() {
  const name = 'skiddle.attempts.' + course.courseId
  let n = 0
  try {
    n = +localStorage.getItem(name) || 0
    localStorage.setItem(name, n + 1)
  } catch {}
  return n + 1
}
function start() {
  abandon()
  run = new Run(course, best)
  rivals.start(best)
  if (ranked) {
    run.attempt = attempt()
    telemetry.track('start', { course: course.courseId, attempt: run.attempt })
  }
  until = 0
  acc = 0
  show('running')
  view.snow.reset()
  view.follow.reset(run.player)
  view.draw(run, 0, false)
  hud()
}
function pause() {
  if (state !== 'running') return
  show('paused')
  $('share').hidden = $('standing').hidden = true
  $('status').textContent = course.name.toUpperCase()
  $('result').textContent = 'Paused'
  $('details').textContent =
    (track
      ? (course.gates.length ? 'Pass between each pair of flags. ' : 'No gates: any line inside the piste counts. ') + course.tip
      : arcade
        ? 'Ski through the flag arches. Groomed lanes add speed.'
        : 'Left of red, right of blue.') +
    ' Hold a turn, release briefly, then turn the other way to link. Brake and turn for a quick pivot.'
  $('resume').hidden = false
}
function resume() {
  if (state === 'paused') show('running')
}
function finish() {
  best = run.best
  finishedAt = performance.now()
  if (run.record)
    try {
      localStorage.setItem(key, JSON.stringify(best))
    } catch {}
  show('finished')
  $('resume').hidden = true
  const medal = medalFor(course.def, run.total)
  $('status').textContent = (medal ? medal.toUpperCase() + ' MEDAL' : 'FINISH') + (run.record ? '  ·  PERSONAL BEST' : '')
  $('result').textContent = run.total.toFixed(2) + ' s'
  $('details').innerText =
    (course.gates.length
      ? run.time.toFixed(2) +
        ' s + ' +
        run.penalty +
        ' s penalties' +
        (run.bonus ? '  −  ' + run.bonus + ' s bonus' : '') +
        '\n' +
        run.passed +
        '/' +
        course.gates.length +
        target +
        '  ·  '
      : run.crashes + ' crashes  ·  ' + run.scrapes + ' off piste  ·  ' + run.jumps + ' airs\n') +
    Math.round(run.peak) +
    ' MPH' +
    (track
      ? '  ·  ' +
        run.lanes.size +
        '/' +
        (course.lanes.length - 1) +
        ' shortcuts' +
        (run.secrets ? '  ·  secret line found' : '')
      : arcade
      ? '  ·  ' + run.boosts + ' boosts'
      : sprint
        ? ''
        : '  ·  ' + run.pumps + '/3 pumps') +
    '\n' +
    run.links +
    ' linked carves  ·  Best  ' +
    best.total.toFixed(2) +
    ' s'
  const today = rivals.finish(run, best)
  if (today) $('details').innerText += '\n' + today
  $('share').hidden = !ranked
  $('standing').hidden = true
  standing = null
  if (!ranked) return
  const finished = run
  telemetry.submit(course, finished, finished.attempt).then((res) => {
    if (!res?.rank || run !== finished || state !== 'finished') return
    standing = res
    $('standing').hidden = false
    $('standing').textContent =
      telemetry.alias + '  ·  #' + res.rank + ' of ' + res.players.toLocaleString('en-US') + ' today'
  })
}
function hud() {
  const p = run.player,
    d = -p.z,
    g = course.gates[run.next]
  $('time').textContent = run.total.toFixed(2) + ' s'
  $('stats').textContent =
    (course.gates.length
      ? run.passed +
        '/' +
        course.gates.length +
        target +
        '  ·  +' +
        run.penalty +
        ' s' +
        (run.bonus ? '  −' + run.bonus + ' s' : '')
      : Math.max(0, Math.ceil(course.length + p.z)) + ' m to go') +
    (run.delta == null
      ? ''
      : '  /  ' + (run.delta > 0 ? '+' : '') + run.delta.toFixed(2))
  $('dial').classList.toggle('boost', run.frames < run.boostUntil)
  const mph = Math.round(p.speed * 2.236936)
  $('speed').textContent = mph
  $('zone').textContent = course.getZoneName(p.z)
  let hint = course.getZoneName(p.z)
  if (g && g.z * -1 - d < 90)
    hint =
      (g.side === 'LEFT' ? '‹  Left of red' : 'Right of blue  ›') +
      '   ' +
      Math.ceil(-g.z - d) +
      ' m'
  else if (d < 75) hint = 'Pass left of red, right of blue'
  else if (d < 400) hint = sprint ? 'Finish straight' : 'Ice ahead'
  else if (!sprint && d > 540 && d < 716) hint = 'Tuck over green crests'
  else if (!sprint && d > 938)
    hint = 'Finish  ·  ' + Math.ceil(course.length - d) + ' m'
  else if (p.surface !== 'GROOMED') hint = p.surface
  if (track) hint = course.hint(run)
  else if (arcade) {
    const dx = g ? g.x - p.x : 0
    hint = !g
      ? 'Finish · ' + Math.max(0, Math.ceil(course.length - d)) + ' m'
      : g.alternate != null
        ? 'Take either arch'
        : (dx > 3 ? 'Right  ›' : dx < -3 ? '‹  Left' : 'Ahead') +
          '  ·  ' +
          Math.ceil(-g.z - d) +
          ' m'
    if (d < 40) hint = 'Flag arches  ·  Groomed lanes'
    if (course.jumps.some((j) => j - d > 0 && j - d < 44))
      hint = 'Jump ahead  ·  Line up'
    if (!p.grounded) hint = 'Airborne'
  }
  $('hint').textContent = hint
  $('flash').hidden = run.frames >= until
  edgeAudio.update(run)
}
function frame(now) {
  requestAnimationFrame(frame)
  if (now <= last) return
  const dt = (now - last) / 1000
  last = now
  if (state === 'finished' && now - finishedAt < 1600) {
    view.draw(run, 1, false, {}, Math.min(dt, 0.1))
    return
  }
  if (state !== 'running') return
  if (dt > 1) {
    pause()
    return
  }
  view.adapt(dt)
  acc += dt
  const cues = {}
  while (acc >= tick && !run.done) {
    acc -= tick
    const ev = run.advance(controls.read(now - acc * 1000)),
      p = run.player
    rivals.tick()
    view.follow.advance(p, tick)
    cues.rebound ||= ev.rebound
    cues.boost ||= ev.boost
    cues.graze ||= ev.graze
    if (ev.boost) run.boostUntil = run.frames + 48
    if (ev.message) {
      $('flash').textContent = ev.message
      until = run.frames + 40
    }
    if (ev.spray) view.snow.emitSpray(...ev.spray)
    if (ev.rebound)
      view.snow.emitSpray(
        p.x,
        p.y,
        p.z,
        Math.sin(p.velAngle) * p.speed,
        -Math.cos(p.velAngle) * p.speed,
        1,
        true,
        true,
      )
    view.snow.addTrail(
      p.x,
      p.z,
      p.heading,
      p.grounded,
      run.frames - run.linkFrame < 14,
      p.technique,
    )
    view.snow.updateParticles(tick)
  }
  view.draw(run, run.done ? 1 : acc / tick, false, cues, dt)
  hud()
  if (run.done) finish()
}
for (const [id, name] of [
  ['daily', 'daily'],
]) {
  $(id).onclick = () => {
    if (name !== route) location.hash = name
  }
}
window.onhashchange = () => location.reload()
function locker(open) {
  $('locker').hidden = !open
  $('routes').hidden = $('best').hidden = open
  $('rider').setAttribute('aria-pressed', open)
  $('rider').textContent = open ? 'Done' : 'Skier'
}
createLocker($('locker'), loadout, (next) => {
  if (storage) writeLoadout(storage, next)
  view.dress(next)
  view.draw(run, 0, true)
})
$('rider').onclick = () => locker($('locker').hidden)
// Rivals: race alone, with three of today's skiers, and/or the RL-trained AI.
let rivalMode = rivalsMode(location.search, storage)
function showRivalMode() {
  $('rivals').querySelector('b').textContent = rivalsLabel(rivalMode)
  $('rivals').setAttribute('aria-pressed', rivalMode.count > 0 || rivalMode.ai)
}
showRivalMode()
$('rivals').onclick = () => {
  rivalMode = nextRivalsMode(rivalMode)
  saveRivalsMode(storage, rivalMode)
  rivals.setMode(rivalMode)
  showRivalMode()
}
$('share').onclick = async () => {
  const url = location.protocol.startsWith('http') ? location.origin + location.pathname : ''
  const text = shareText(course, run, standing, url)
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ text })
    else {
      await navigator.clipboard.writeText(text)
      $('share').textContent = 'Copied'
      setTimeout(() => ($('share').textContent = 'Share'), 1500)
    }
    telemetry.track('share', { course: course.courseId })
  } catch {}
}
$('home').onclick = menu
$('pause').onclick = pause
$('retry').onclick = $('start').onclick = start
$('resume').onclick = resume
window.onblur = pause
document.onvisibilitychange = () => {
  if (document.hidden) pause()
}
window.onresize = () => {
  view.resize()
  view.draw(run, run.done ? 1 : acc / tick, state === 'menu')
}
telemetry.session()
menu()
requestAnimationFrame(frame)
