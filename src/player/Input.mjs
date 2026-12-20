export function input(action) {
  const active = new Map()
  let hop = false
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
  function press(id, key) {
    if (key === 'hop') hop = true
    active.set(id, key)
  }
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Enter' && e.target.tagName === 'BUTTON') return
    if (mapping[e.code] || ['KeyR', 'Escape', 'Enter', 'KeyP'].includes(e.code))
      e.preventDefault()
    if (e.repeat) return
    if (mapping[e.code]) press(e.code, mapping[e.code])
    else action(e.code)
  })
  window.addEventListener('keyup', (e) => active.delete(e.code))
  const buttons = document.querySelectorAll('[data-key]')
  for (const button of buttons) {
    button.onpointerdown = (e) => {
      button.setPointerCapture(e.pointerId)
      press(e.pointerId, button.dataset.key)
      button.classList.add('on')
    }
    button.onlostpointercapture =
      button.onpointercancel =
      button.onpointerup =
        (e) => {
          active.delete(e.pointerId)
          button.classList.remove('on')
        }
  }
  return {
    read() {
      const keys = { left: false, right: false, tuck: false, brake: false }
      for (const key of active.values()) keys[key] = true
      keys.hop = hop
      hop = false
      return keys
    },
    clear() {
      active.clear()
      hop = false
      buttons.forEach((b) => b.classList.remove('on'))
    },
  }
}
