// "Every line": a 1080x1350 top-down poster of the day's course with every
// player's best run traced on it. Called by pipeline/render.mjs.
//
// The track is cut into side-by-side strips read top to bottom, left to
// right, in true geometry: each strip is as wide as the lanes in it, and the
// strip count is whatever gives the largest scale (usually 4 or 5).
import { dailyCourse, GAME_NAME } from '../../src/daily/Daily.mjs'
import { replayRun } from '../../src/race/Replay.mjs'

const W = 1080,
  H = 1350,
  TOP = 200,
  BOTTOM = 76,
  GAP = 26,
  MARGIN = 3
const NAVY = '#102d48',
  ORANGE = '#ff5425',
  ROCK = '#7d8794',
  CREVASSE = '#2f6f9f'
const MEDALS = ['#f5b301', '#9fb1c4', '#d27a3e']

function draw(cfg) {
  const course = dailyCourse(cfg.dateKey)
  const cast = cfg.cast || []
  const canvas = document.getElementById('map')
  const ratio = cfg.pixelRatio || devicePixelRatio
  canvas.width = W * ratio
  canvas.height = H * ratio
  canvas.style.width = W + 'px'
  canvas.style.height = H + 'px'
  const ctx = canvas.getContext('2d')
  ctx.scale(ratio, ratio)
  ctx.fillStyle = '#eaf6ff'
  ctx.fillRect(0, 0, W, H)

  const { strips, span, s } = layout(course)
  const toScreen = (x, d) => {
    const k = Math.min(strips.length - 1, Math.max(0, Math.floor(d / span)))
    const st = strips[k]
    return [st.left + (x - st.lo) * s, st.top + (d - k * span) * s, k]
  }

  // Snow, ice and powder on a 1 m grid; the banks between lanes are shaded.
  strips.forEach((st, k) => {
    for (let d = k * span; d < Math.min(course.length, (k + 1) * span); d += 1)
      for (let x = Math.floor(st.lo); x < st.hi; x += 1) {
        const out = course.edgeDistance(x + 0.5, d + 0.5)
        const type = course.getSurfaceType(x + 0.5, -(d + 0.5))
        ctx.fillStyle =
          out > 0.5 ? '#cfe1f3' : type === 'ICE' ? '#a9e6fb' : type === 'POWDER' ? '#dbe9f9' : '#ffffff'
        const [sx, sy] = toScreen(x, d)
        ctx.fillRect(sx, sy, s + 0.6, s + 0.6)
      }
  })
  // Rollers, start, finish and kickers across their lane.
  const main = course.lanes[0]
  const rule = (d, color, width, lane = main) => {
    const c0 = course.laneX(lane, d),
      half = course.halfAt(lane, d)
    const [a, b] = toScreen(c0 - half, d),
      [c] = toScreen(c0 + half, d)
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.beginPath()
    ctx.moveTo(a, b)
    ctx.lineTo(c, b)
    ctx.stroke()
  }
  for (const d of course.rollers) rule(d, '#1cc6ab', 2)
  rule(0.5, NAVY, 3)
  rule(course.length - 0.5, ORANGE, 3)
  for (const j of course.jumps) {
    const lane = course.lanes.find((l) => l.id === j.lane)
    if (j.gap && course.inGap) {
      // The pit to clear, cell by cell so snow bridges stay white. Crevasses
      // are glacier blue.
      for (let d = Math.floor(j.d); d < j.d + j.gap + 2; d += 1) {
        const c0 = course.laneX(lane, d),
          half = course.halfAt(lane, d) + 6
        for (let x = Math.floor(c0 - half); x < c0 + half; x += 1) {
          if (!course.inGap(x + 0.5, d + 0.5)) continue
          const [sx, sy] = toScreen(x, d)
          ctx.fillStyle = j.crevasse ? CREVASSE : '#8fa9c4'
          ctx.fillRect(sx, sy, s + 0.6, s + 0.6)
        }
      }
    } else if (j.gap) {
      // The gap to clear: dark across the lane from lip to landing.
      for (let d = j.d + 3; d < j.d + j.gap; d += 1) rule(d, '#8fa9c4', s + 0.6, lane)
    }
    rule(j.d, '#ff9f1c', 4, lane)
  }
  // Trees and rocks, at their real size where the map is large enough.
  for (const t of course.trees) {
    const [x, y] = toScreen(t.x, -t.z)
    ctx.fillStyle = t.kind === 'rock' ? ROCK : '#205369'
    ctx.beginPath()
    ctx.arc(x, y, t.kind === 'rock' ? Math.max(3.4, t.r * s) : 3.2, 0, Math.PI * 2)
    ctx.fill()
  }

  // Every line. Lines build up where players agree.
  const alpha = Math.max(0.035, Math.min(0.5, 2.2 / Math.sqrt(cast.length || 1)))
  // Red marks: missed gates, and where runs hit a tree or rock.
  const misses = []
  const paths = cast.map((c) => {
    const pts = []
    let seen = 0,
      crashes = 0
    replayRun(course, c.inputs, (run) => {
      const p = run.player
      if (run.frames % 3 === 0 || run.done) pts.push([p.x, -p.z])
      if (run.gateLog.length > seen) {
        if (!run.gateLog[seen]) misses.push([p.x, -p.z])
        seen = run.gateLog.length
      }
      if (run.crashes > crashes) {
        misses.push([p.x, -p.z])
        crashes = run.crashes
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
    ctx.arc(sx, sy, 3.2, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
  paths.slice(0, 3).reverse().forEach((pts, i, all) => stroke(pts, MEDALS[all.length - 1 - i], 3))
  // Gates on top so the lines read against them: a flag either side of each
  // ring, where the game puts them. Tight gates fly red.
  for (const g of course.gates)
    for (const ring of g.rings) {
      ctx.fillStyle = ring.r < 4 ? '#ff303c' : '#1261fa'
      for (const side of [-1, 1]) {
        const [x, y] = toScreen(ring.x + side * (ring.r + 2.3), -g.z)
        ctx.fillRect(x - 3.5, y - 3.5, 7, 7)
      }
    }
  // Branch names over their lanes, on top of everything.
  ctx.font = '700 13px Arial, "Liberation Sans", sans-serif'
  ctx.textAlign = 'center'
  ctx.lineJoin = 'round'
  for (const l of course.lanes.slice(1)) {
    const d = (l.from + l.to) / 2
    const [x, y] = toScreen(course.laneX(l, d), d)
    ctx.lineWidth = 4
    ctx.strokeStyle = '#ffffff'
    ctx.strokeText(l.name.toUpperCase(), x, y)
    ctx.fillStyle = '#b07a00'
    ctx.fillText(l.name.toUpperCase(), x, y)
  }

  // Header and footer.
  ctx.textAlign = 'center'
  ctx.fillStyle = '#46698d'
  ctx.font = '700 17px Arial, "Liberation Sans", sans-serif'
  ctx.letterSpacing = '4px'
  ctx.fillText('EVERY LINE DOWN ' + course.name.toUpperCase(), W / 2, 62)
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
    ['#e11d48', course.gates.length ? 'missed gate' : 'crash'],
    [MEDALS[0], 'fastest line'],
    ['#ff9f1c', 'kicker'],
    course.trees.some((t) => t.kind === 'rock') && [ROCK, 'rock'],
    course.rollers.length && ['#1cc6ab', 'roller'],
    course.lanes.some((l) => l.ice?.length) && ['#a9e6fb', 'ice'],
    course.jumps.some((j) => j.crevasse) && [CREVASSE, 'crevasse'],
  ].filter(Boolean)
  let lx = W / 2 - legend.length * 75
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

// Strip count and scale that fit the whole track largest. Each strip spans
// `span` metres downhill and the x range of every lane in it.
export function layout(course) {
  let best
  for (let n = 3; n <= 7; n++) {
    const span = course.length / n
    const strips = []
    for (let k = 0; k < n; k++) {
      let lo = Infinity,
        hi = -Infinity
      for (let d = k * span; d <= (k + 1) * span; d += 2)
        for (const l of course.lanes)
          if (d >= l.from && d <= l.to) {
            const x = course.laneX(l, d),
              h = course.halfAt(l, d) + MARGIN
            lo = Math.min(lo, x - h)
            hi = Math.max(hi, x + h)
          }
      strips.push({ lo, hi })
    }
    const width = strips.reduce((a, st) => a + st.hi - st.lo, 0)
    const s = Math.min((H - TOP - BOTTOM) / span, (W - 60 - GAP * (n - 1)) / width)
    if (!best || s > best.s) best = { strips, span, s }
  }
  const { strips, span, s } = best
  let left = (W - strips.reduce((a, st) => a + (st.hi - st.lo) * s, 0) - GAP * (strips.length - 1)) / 2
  const top = TOP + (H - TOP - BOTTOM - span * s) / 2
  for (const st of strips) {
    st.left = left
    st.top = top
    left += (st.hi - st.lo) * s + GAP
  }
  return best
}

window.lineMap = { draw }
window.mapReady = true
