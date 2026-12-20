// "Every line": a 1080x1350 top-down poster of the day's course with every
// player's best run traced on it. Called by pipeline/render.mjs.
import { dailyCourse, GAME_NAME } from '../../src/daily/Daily.mjs'
import { replayRun } from '../../src/race/Replay.mjs'

const W = 1080,
  H = 1350,
  STRIPS = 4,
  HALF = 24
const NAVY = '#102d48',
  ORANGE = '#ff5425'
const MEDALS = ['#f5b301', '#9fb1c4', '#d27a3e']

function draw(cfg) {
  const course = dailyCourse(cfg.dateKey)
  const cast = cfg.cast || []
  const canvas = document.getElementById('map')
  canvas.width = W * devicePixelRatio
  canvas.height = H * devicePixelRatio
  canvas.style.width = W + 'px'
  canvas.style.height = H + 'px'
  const ctx = canvas.getContext('2d')
  ctx.scale(devicePixelRatio, devicePixelRatio)
  ctx.fillStyle = '#eaf6ff'
  ctx.fillRect(0, 0, W, H)

  const top = 200,
    bottom = 76
  const span = Math.ceil(course.length / STRIPS)
  const s = (H - top - bottom) / span
  const gap = 34,
    stripW = HALF * 2 * s
  const left0 = (W - (STRIPS * stripW + (STRIPS - 1) * gap)) / 2
  const toScreen = (x, d) => {
    const k = Math.min(STRIPS - 1, Math.max(0, Math.floor(d / span)))
    return [left0 + k * (stripW + gap) + (x + HALF) * s, top + (d - k * span) * s, k]
  }

  // Snow, ice and powder, sampled on a 1 m grid.
  for (let k = 0; k < STRIPS; k++)
    for (let d = k * span; d < Math.min(course.length, (k + 1) * span); d += 1)
      for (let x = -HALF; x < HALF; x += 1) {
        const type = course.getSurfaceType(x + 0.5, -(d + 0.5))
        const off = Math.abs(x + 0.5) > 22
        ctx.fillStyle = off ? '#cfe1f3' : type === 'ICE' ? '#a9e6fb' : type === 'POWDER' ? '#dbe9f9' : '#ffffff'
        const [sx, sy] = toScreen(x, d)
        ctx.fillRect(sx, sy, s + 0.6, s + 0.6)
      }
  // Rollers, start and finish.
  const rule = (d, color, width) => {
    const [a, b] = toScreen(-22, d),
      [c] = toScreen(22, d)
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.beginPath()
    ctx.moveTo(a, b)
    ctx.lineTo(c, b)
    ctx.stroke()
  }
  for (const d of course.rollers) rule(d, '#1cc6ab', 2)
  rule(0.5, NAVY, 3)
  rule(Math.min(course.length - 0.5, span * STRIPS - 0.5), ORANGE, 3)
  // Trees: the glade line and the forest edge.
  ctx.fillStyle = '#205369'
  for (const t of course.trees) {
    const [x, y] = toScreen(t.x, -t.z)
    ctx.beginPath()
    ctx.arc(x, y, 3.2, 0, Math.PI * 2)
    ctx.fill()
  }

  // Every line. Lines build up where players agree.
  const alpha = Math.max(0.035, Math.min(0.5, 2.2 / Math.sqrt(cast.length || 1)))
  const misses = []
  const paths = cast.map((c) => {
    const pts = []
    let seen = 0
    replayRun(course, c.inputs, (run) => {
      const p = run.player
      if (run.frames % 3 === 0 || run.done) pts.push([p.x, -p.z])
      if (run.gateLog.length > seen) {
        if (!run.gateLog[seen]) misses.push([p.x, -p.z])
        seen = run.gateLog.length
      }
    })
    return pts
  })
  function stroke(pts, color, width) {
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.lineJoin = 'round'
    ctx.beginPath()
    let strip = -1
    for (const [x, d] of pts) {
      if (d > course.length) break
      const [sx, sy, k] = toScreen(x, d)
      if (k !== strip) ctx.moveTo(sx, sy)
      else ctx.lineTo(sx, sy)
      strip = k
    }
    ctx.stroke()
  }
  ctx.globalAlpha = alpha
  for (const pts of paths.slice(3)) stroke(pts, NAVY, 1.2)
  ctx.globalAlpha = Math.max(0.12, Math.min(0.7, 3 / Math.sqrt(misses.length || 1)))
  ctx.fillStyle = '#e11d48'
  for (const [x, d] of misses) {
    const [sx, sy] = toScreen(x, d)
    ctx.beginPath()
    ctx.arc(sx, sy, 2.4, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
  paths.slice(0, 3).reverse().forEach((pts, i, all) => stroke(pts, MEDALS[all.length - 1 - i], 3))
  // Gates on top so the lines read against them.
  for (const g of course.gates) {
    const [x, y] = toScreen(g.x, -g.z)
    ctx.fillStyle = g.side === 'LEFT' ? '#ff303c' : '#1261fa'
    ctx.fillRect(x - 4, y - 4, 8, 8)
  }

  // Header and footer.
  ctx.textAlign = 'center'
  ctx.fillStyle = '#46698d'
  ctx.font = '700 17px Arial, "Liberation Sans", sans-serif'
  ctx.letterSpacing = '4px'
  ctx.fillText('EVERY LINE DOWN THE MOUNTAIN', W / 2, 62)
  ctx.letterSpacing = '0px'
  ctx.fillStyle = NAVY
  ctx.font = 'italic 900 74px Arial, "Liberation Sans", sans-serif'
  const title = `${(cfg.brand || GAME_NAME).toUpperCase()}`
  const num = ` #${course.day}`
  const tw = ctx.measureText(title + '.' + num).width
  ctx.textAlign = 'left'
  let x = W / 2 - tw / 2
  ctx.fillText(title, x, 138)
  x += ctx.measureText(title).width
  ctx.fillStyle = ORANGE
  ctx.fillText('.', x, 138)
  x += ctx.measureText('.').width
  ctx.fillStyle = NAVY
  ctx.fillText(num, x, 138)
  ctx.textAlign = 'center'
  ctx.font = '700 20px Arial, "Liberation Sans", sans-serif'
  const date = new Date(cfg.dateKey + 'T12:00:00Z').toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC',
  })
  ctx.fillText(`${cast.length.toLocaleString('en-US')} ${cast.length === 1 ? 'skier' : 'skiers'} · ${date}`, W / 2, 176)
  ctx.font = '700 16px Arial, "Liberation Sans", sans-serif'
  ctx.fillStyle = '#46698d'
  const legend = [
    ['#e11d48', 'missed gate'],
    [MEDALS[0], 'fastest line'],
    ['#1cc6ab', 'roller'],
    ['#a9e6fb', 'ice'],
  ]
  let lx = W / 2 - 300
  for (const [color, label] of legend) {
    ctx.fillStyle = color
    ctx.fillRect(lx, H - 44, 16, 16)
    ctx.fillStyle = '#46698d'
    ctx.textAlign = 'left'
    ctx.fillText(label, lx + 24, H - 30)
    lx += 150
  }
  if (cfg.synthetic) {
    ctx.fillStyle = '#e11d48'
    ctx.fillRect(0, 0, W, 26)
    ctx.fillStyle = '#fff'
    ctx.textAlign = 'center'
    ctx.font = '700 13px Arial, "Liberation Sans", sans-serif'
    ctx.fillText('REHEARSAL · SYNTHETIC PLAYERS · DO NOT POST', W / 2, 18)
  }
  return { lines: paths.length, misses: misses.length }
}

window.lineMap = { draw }
window.mapReady = true
