export function input(action) {
  const active = new Map()
  // A single display frame may cover several physics ticks. Preserve the
  // release interval even when both edge changes arrive before the next draw.
  const pending = []
  const mapping = {
    KeyA: 'left',
    ArrowLeft: 'left',
    KeyD: 'right',
    ArrowRight: 'right',
    KeyW: 'tuck',
    ArrowUp: 'tuck',
    KeyS: 'brake',
    ArrowDown: 'brake',
    Space: 'hop',
  }
  function queueInput(id, key) {
    pending.push({ id, key, at: performance.now() })
  }
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Enter' && e.target.tagName === 'BUTTON') return
    if (mapping[e.code] || ['KeyR', 'Escape', 'Enter', 'KeyP'].includes(e.code))
      e.preventDefault()
    if (e.repeat) return
    if (mapping[e.code]) queueInput(e.code, mapping[e.code])
    else action(e.code)
  })
  window.addEventListener(
    'keyup',
    (e) => mapping[e.code] && queueInput(e.code, null),
  )
  const buttons = document.querySelectorAll('[data-key]')
  for (const button of buttons) {
    button.onpointerdown = (e) => {
      button.setPointerCapture(e.pointerId)
      queueInput(e.pointerId, button.dataset.key)
      button.classList.add('on')
    }
    button.onlostpointercapture =
      button.onpointercancel =
      button.onpointerup =
        (e) => {
          queueInput(e.pointerId, null)
          button.classList.remove('on')
        }
  }
  return {
    read(until) {
      let hop = false
      while (pending.length && pending[0].at <= until) {
        const { id, key } = pending.shift()
        if (!key) active.delete(id)
        else if (key === 'hop') hop = true
        else active.set(id, key)
      }
      const keys = { left: false, right: false, tuck: false, brake: false }
      for (const key of active.values()) keys[key] = true
      keys.hop = hop
      return keys
    },
    clear() {
      active.clear()
      pending.length = 0
      buttons.forEach((b) => b.classList.remove('on'))
    },
  }
}
