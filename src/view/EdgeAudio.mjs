// All sound is synthesized locally. One filtered noise loop covers both
// the edge hiss and the lower, rougher sideways scrape.
export function createEdgeAudio(button) {
  let ctx,
    master,
    filter,
    noiseGain,
    enabled = true,
    running = false
  try {
    enabled = localStorage.getItem('skiddle.sound') !== 'off'
  } catch {}
  const Audio = window.AudioContext || window.webkitAudioContext
  button.disabled = !Audio
  button.setAttribute('aria-pressed', !!Audio && enabled)
  function unlock() {
    if (!Audio || !enabled) return
    if (!ctx) {
      ctx = new Audio()
      master = ctx.createGain()
      master.gain.value = 0
      master.connect(ctx.destination)
      const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
      const samples = buffer.getChannelData(0)
      for (let i = 0; i < samples.length; i++)
        samples[i] = Math.random() * 2 - 1
      const source = ctx.createBufferSource()
      source.buffer = buffer
      source.loop = true
      filter = ctx.createBiquadFilter()
      filter.type = 'bandpass'
      filter.Q.value = 0.85
      noiseGain = ctx.createGain()
      noiseGain.gain.value = 0
      source.connect(filter).connect(noiseGain).connect(master)
      source.start()
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  }
  function tone(from, to, level, duration) {
    if (!ctx || !running || !enabled) return
    const osc = ctx.createOscillator(),
      env = ctx.createGain(),
      t = ctx.currentTime
    osc.frequency.setValueAtTime(from, t)
    osc.frequency.exponentialRampToValueAtTime(to, t + duration)
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(level, t + 0.009)
    env.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    osc.connect(env).connect(master)
    osc.start(t)
    osc.stop(t + duration + 0.01)
  }
  function play(active) {
    running = active
    button.hidden = active
    if (active)
      try {
        unlock()
      } catch {
        enabled = false
        button.setAttribute('aria-pressed', false)
      }
    if (master)
      master.gain.setTargetAtTime(
        active && enabled ? 1 : 0,
        ctx.currentTime,
        0.012,
      )
  }
  button.onclick = () => {
    enabled = !enabled
    button.setAttribute('aria-pressed', enabled)
    try {
      localStorage.setItem('skiddle.sound', enabled ? 'on' : 'off')
    } catch {}
    play(running)
    button.blur()
  }
  let prev
  function update(run) {
    if (!noiseGain || !enabled || !running) return
    const p = run.player,
      kind = p.grounded ? p.technique : 'Air'
    const skid = ['Brake', 'Skid', 'Pivot'].includes(kind)
    const carve = kind === 'Loaded' || kind === 'Carve'
    const t = ctx.currentTime
    filter.frequency.setTargetAtTime(skid ? 630 : 1300 + p.speed * 37, t, 0.035)
    noiseGain.gain.setTargetAtTime(
      (skid ? 0.43 : carve ? 0.13 : 0) * Math.min(1, p.speed / 18),
      t,
      0.024,
    )
    if (kind === 'Loaded' && prev !== 'Loaded') tone(580, 760, 0.027, 0.085)
    if (run.linkFrame !== undefined && run.linkFrame !== run.heardFrame) {
      run.heardFrame = run.linkFrame
      tone(830, 1320, 0.054, 0.17)
    }
    prev = kind
  }
  return { play, update }
}
