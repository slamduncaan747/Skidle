import { linkThreshold, releaseMax } from '../player/Edges.mjs'

// Anchor the timing cue to the projected skis. The arc fills during the turn
// and drains during the neutral interval. The arrow points to the next edge.
export function createCue() {
  const cue = document.getElementById('cue')
  const bar = document.getElementById('charge')
  const spark = document.getElementById('spark')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  return function update(run, anchor) {
    const p = run.player
    const age = run.frames - (run.linkFrame ?? -100)
    const slide = ['Skid', 'Pivot', 'Brake'].includes(p.technique)
    const loaded = p.carveEnergy >= linkThreshold && p.neutral > 0
    const kind = slide
      ? 'Slide'
      : p.technique === 'Switch'
        ? 'Switch'
        : loaded || p.technique === 'Loaded'
          ? 'Loaded'
          : age < 13
            ? 'Link'
            : p.technique
    const visible =
      p.grounded &&
      (['Slide', 'Link', 'Loaded', 'Switch', 'Carve'].includes(kind) ||
        p.carveEnergy >= linkThreshold)
    cue.hidden = !visible
    if (!visible) return
    cue.dataset.kind = kind
    cue.dataset.side = p.edgeDir > 0 ? 'right' : 'left'
    cue.style.transform =
      'translate(' +
      (anchor.x + 1) * 50 +
      'vw,' +
      (1 - anchor.y) * 50 +
      'vh) translate(-50%,-39%)'
    const charge =
      kind === 'Switch'
        ? Math.max(0.05, 1 - p.neutral / releaseMax)
        : Math.min(1, p.carveEnergy / linkThreshold)
    bar.style.strokeDasharray = charge + ' 1'
    if (kind === 'Link') {
      const t = age / 13
      spark.style.opacity = Math.min(1, (1 - t) * 2)
      spark.setAttribute(
        'transform',
        'translate(100 30) scale(' +
          (reduced.matches ? 1 : 0.74 + t * 0.53) +
          ') translate(-100 -30)',
      )
    }
  }
}
