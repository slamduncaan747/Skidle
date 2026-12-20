import { dailyCourse, localDateKey } from './daily/Daily.mjs'
import { shareText } from './daily/Share.mjs'
import { createTelemetry } from './net/Telemetry.mjs'
import { Run, tick } from './race/Run.mjs'
import { input } from './player/Input.mjs'
import { world } from './view/World.mjs'

const $ = (id) => document.getElementById(id)
let sprint = location.hash === '#sprint'
const course = dailyCourse(localDateKey(), sprint),
  key = 'skiddle.v1.' + course.id,
  telemetry = createTelemetry()
let standing
let best
try {
  best = JSON.parse(localStorage.getItem(key))
} catch {}
let run = new Run(course, best),
  state = 'menu',
  last,
  acc = 0,
  until = 0
let view
try {
  view = world(course)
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
  abandon()
  show('menu')
  run = new Run(course, best)
  $('full').firstChild.textContent = course.title + ' '
  $('full').setAttribute('aria-pressed', !sprint)
  $('short').setAttribute('aria-pressed', sprint)
  $('best').textContent = best
    ? 'Best  ' + best.total.toFixed(2) + ' s   ·   Ghost on'
    : '8 gates   ·   +2 s per miss'
  view.snow.reset()
  view.draw(run, 0, true)
}
// Players restart a lot; where they bail out is worth knowing.
function abandon() {
  if (state === 'menu' || !run.frames || run.done) return
  telemetry.track('abandon', {
    course: course.id,
    frames: run.frames,
    distance: Math.round(-run.player.z),
    penalty: run.penalty,
  })
}
function attempt() {
  const name = 'skiddle.attempts.' + course.id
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
  run.attempt = attempt()
  telemetry.track('start', { course: course.id, attempt: run.attempt })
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
  $('share').hidden = $('standing').hidden = true
  $('details').textContent =
    'Pass left of red flags and right of blue. Release tuck for sharper turns.'
  $('resume').hidden = false
}
function resume() {
  if (state === 'paused') show('running')
}
function finish() {
  best = run.best
  if (run.record)
    try {
      localStorage.setItem(key, JSON.stringify(best))
    } catch {}
  show('finished')
  $('resume').hidden = true
  $('share').hidden = false
  standing = null
  const finished = run
  telemetry.submit(course, finished, finished.attempt).then((res) => {
    if (!res?.rank || run !== finished || state !== 'finished') return
    standing = res
    $('standing').hidden = false
    $('standing').textContent =
      telemetry.alias +
      '  ·  #' +
      res.rank +
      ' of ' +
      res.players.toLocaleString('en-US') +
      ' today'
  })
  $('status').textContent = run.record ? 'NEW PERSONAL BEST' : 'FINISH'
  $('result').textContent = run.total.toFixed(2) + ' s'
  $('details').innerText =
    run.time.toFixed(2) +
    ' s + ' +
    run.penalty +
    ' s penalties\n' +
    run.passed +
    '/8 gates  ·  ' +
    Math.round(run.peak) +
    ' km/h' +
    (sprint ? '' : '  ·  ' + run.pumps + '/3 pumps') +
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
    '/8 gates  ·  +' +
    run.penalty +
    ' s' +
    (run.delta == null
      ? ''
      : '  /  ' + (run.delta > 0 ? '+' : '') + run.delta.toFixed(2))
  $('speed').textContent = Math.round(p.speed * 3.6) + ' km/h'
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
  $('hint').textContent = hint
  $('flash').hidden = run.frames >= until
}
function frame(now) {
  requestAnimationFrame(frame)
  if (state !== 'running') return
  const dt = Math.max(0, (now - last) / 1000)
  last = now
  if (dt > 1) {
    pause()
    return
  }
  view.adapt(dt)
  acc += dt
  while (acc >= tick && !run.done) {
    acc -= tick
    const ev = run.advance(controls.read()),
      p = run.player
    if (ev.message) {
      $('flash').textContent = ev.message
      until = run.frames + 40
    }
    if (ev.spray) view.snow.emitSpray(...ev.spray)
    view.snow.addTrail(p.x, p.z, p.heading, p.grounded)
    view.snow.updateParticles(tick)
  }
  view.draw(run, dt, false)
  hud()
  if (run.done) finish()
}
$('short').onclick = () => {
  if (!sprint) location.hash = 'sprint'
}
$('full').onclick = () => {
  if (sprint) location.hash = 'full'
}
window.onhashchange = () => location.reload()
$('home').onclick = menu
$('share').onclick = async () => {
  const text = shareText(
    course,
    run,
    standing,
    location.protocol.startsWith('http') ? location.origin + location.pathname : '',
  )
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches)
      await navigator.share({ text })
    else {
      await navigator.clipboard.writeText(text)
      $('share').textContent = 'Copied'
      setTimeout(() => ($('share').textContent = 'Share'), 1500)
    }
    telemetry.track('share', { course: course.id })
  } catch {}
}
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
telemetry.session()
menu()
requestAnimationFrame(frame)
