import { cometPass } from './levels/Comet.mjs'
import { momentum, powderSurf, steeringAt } from './player/SkiController.mjs'
import { sunridge } from './levels/Sunridge.mjs'
import { Run, tick } from './race/Run.mjs'
import { input } from './player/Input.mjs'
import { world } from './view/World.mjs'
import { readLoadout, writeLoadout } from './character/Loadout.mjs'
import { createLocker } from './view/Locker.mjs'

const $ = (id) => document.getElementById(id)
const [route = 'comet', mode = 'test'] = location.hash
  .slice(1)
  .split('/')
  .map((v) => v || undefined)
const sprint = route === 'sprint',
  arcade = route === 'comet'
const handling = mode === 'classic' ? powderSurf : momentum
const course = arcade ? cometPass() : sunridge(sprint)
const key =
  'skiddle.v1.' + course.name + (handling === momentum ? '.momentum' : '')
const target = arcade ? ' rings' : ' gates'
let best,
  storage = null
try {
  storage = localStorage
} catch {}
const loadout = storage ? readLoadout(storage) : readLoadout({ getItem: () => null })
try {
  best = JSON.parse(localStorage.getItem(key))
} catch {}
let run = new Run(course, best, handling),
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
const controls = input((code) => {
  if (code === 'KeyR') start()
  if (code === 'Enter' && state !== 'running')
    state === 'paused' ? resume() : start()
  if (['Escape', 'KeyP'].includes(code))
    state === 'running' ? pause() : resume()
})
function show(next) {
  state = next
  controls.clear()
  document.activeElement?.blur()
  $('hud').hidden = state !== 'running'
  $('menu').hidden = state !== 'menu'
  $('overlay').hidden = !['paused', 'finished'].includes(state)
  $('help').hidden = !$('overlay').hidden
  acc = 0
  last = performance.now()
}
function menu() {
  show('menu')
  locker(false)
  run = new Run(course, best, handling)
  $('full').setAttribute('aria-pressed', route === 'full')
  $('short').setAttribute('aria-pressed', sprint)
  $('comet').setAttribute('aria-pressed', arcade)
  $('test').setAttribute('aria-pressed', handling === momentum)
  $('classic').setAttribute('aria-pressed', handling === powderSurf)
  $('best').textContent = best
    ? 'Best  ' + best.total.toFixed(2) + ' s   ·   Ghost on'
    : course.gates.length + target + '   ·   +2 s per miss'
  view.snow.reset()
  view.draw(run, 0, true)
}
function start() {
  run = new Run(course, best, handling)
  until = 0
  show('running')
  view.snow.reset()
  view.draw(run, 0, false)
  hud()
}
function pause() {
  if (state !== 'running') return
  show('paused')
  $('status').textContent = course.name.toUpperCase()
  $('result').textContent = 'Paused'
  $('details').textContent =
    (arcade
      ? 'Thread the gold rings. Violet strips boost speed.'
      : 'Left of red, right of blue.') +
    (handling === momentum
      ? ' Slow down to turn tighter.'
      : ' Release tuck for sharper turns.')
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
  $('status').textContent = run.record ? 'NEW PERSONAL BEST' : 'FINISH'
  $('result').textContent = run.total.toFixed(2) + ' s'
  $('details').innerText =
    run.time.toFixed(2) +
    ' s + ' +
    run.penalty +
    ' s penalties\n' +
    run.passed +
    '/' +
    course.gates.length +
    target +
    '  ·  ' +
    Math.round(run.peak) +
    ' MPH' +
    (arcade
      ? '  ·  ' + run.boosts + ' boosts'
      : sprint
        ? ''
        : '  ·  ' + run.pumps + '/3 pumps') +
    '\nBest  ' +
    best.total.toFixed(2) +
    ' s'
}
function hud() {
  const p = run.player,
    d = -p.z,
    g = course.gates[run.next]
  $('progress').style.width = Math.min(100, (d / course.length) * 100) + '%'
  $('time').textContent = run.total.toFixed(2) + ' s'
  $('stats').textContent =
    run.passed +
    '/' +
    course.gates.length +
    target +
    '  ·  +' +
    run.penalty +
    ' s' +
    (run.delta == null
      ? ''
      : '  /  ' + (run.delta > 0 ? '+' : '') + run.delta.toFixed(2))
  $('dial').classList.toggle('boost', run.frames < run.boostUntil)
  const mph = Math.round(p.speed * 2.236936)
  $('speed').textContent = mph
  $('zone').textContent = course.getZoneName(p.z)
  $('meter').style.strokeDasharray = Math.min(100, mph / 1.04) + ' 100'
  $('angle').textContent = p.grounded
    ? 'LIMIT ' +
      Math.round((steeringAt(p.speed, handling).limit * 180) / Math.PI) +
      '°'
    : 'AIR'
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
  if (arcade) {
    const dx = g ? g.x - p.x : 0
    hint = !g
      ? 'Finish · ' + Math.max(0, Math.ceil(course.length - d)) + ' m'
      : g.alternate != null
        ? 'Take either ring'
        : (dx > 3 ? 'Right  ›' : dx < -3 ? '‹  Left' : 'Ahead') +
          '  ·  ' +
          Math.ceil(-g.z - d) +
          ' m'
    if (d < 40) hint = 'Gold rings  ·  Violet boosts'
    if (course.jumps.some((j) => j - d > 0 && j - d < 44))
      hint = 'Jump ahead  ·  Line up'
    if (!p.grounded) hint = 'Airborne'
  }
  $('hint').textContent = hint
  $('flash').hidden = run.frames >= until
}
function frame(now) {
  requestAnimationFrame(frame)
  const dt = Math.max(0, (now - last) / 1000)
  last = now
  if (state === 'finished' && now - finishedAt < 1600) {
    view.draw(run, Math.min(dt, 0.1), false)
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
    const ev = run.advance(controls.read()),
      p = run.player
    cues.rebound ||= ev.rebound
    cues.boost ||= ev.boost
    cues.graze ||= ev.graze
    if (ev.boost) run.boostUntil = run.frames + 48
    if (ev.message) {
      $('flash').textContent = ev.message
      until = run.frames + 40
    }
    if (ev.spray) view.snow.emitSpray(...ev.spray)
    view.snow.addTrail(p.x, p.z, p.heading, p.grounded)
    view.snow.updateParticles(tick)
  }
  view.draw(run, dt, false, cues)
  hud()
  if (run.done) finish()
}
for (const [id, name] of [
  ['short', 'sprint'],
  ['full', 'full'],
  ['comet', 'comet'],
]) {
  $(id).onclick = () => {
    if (name !== route) location.hash = name + '/' + mode
  }
}
for (const id of ['test', 'classic'])
  $(id).onclick = () => {
    if (mode !== id) location.hash = route + '/' + id
  }
window.onhashchange = () => location.reload()
function locker(open) {
  $('locker').hidden = !open
  $('routes').hidden = $('modes').hidden = $('best').hidden = open
  $('rider').setAttribute('aria-pressed', open)
  $('rider').textContent = open ? 'Done' : 'Skier'
}
createLocker($('locker'), loadout, (next) => {
  if (storage) writeLoadout(storage, next)
  view.dress(next)
  view.draw(run, 0, true)
})
$('rider').onclick = () => locker($('locker').hidden)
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
  view.draw(run, 0, state === 'menu')
}
menu()
requestAnimationFrame(frame)
