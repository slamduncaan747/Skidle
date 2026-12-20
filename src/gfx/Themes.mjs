// A theme is the full look of a level: sky, light, fog, snow and palette.
// Level art picks one by name and may override any field.

export const themes = {
  alpineDay: {
    sky: {
      stops: [
        [0, '#2f8fd0'],
        [0.55, '#9fdcff'],
        [0.86, '#e6f6ff'],
        [1, '#fff3de'],
      ],
      horizon: 0.5,
      sun: { x: 0.81, y: 0.13, size: 0.045, color: '#fffdf1', glow: '#fff4cf' },
      clouds: { color: '#ffffff', count: 7, alpha: 0.5, band: [0.1, 0.3] },
      ridges: [
        { base: 0.27, amp: 0.15, freq: 5.3, seed: 341, lit: '#fbfdff', mid: '#cfe4f4', shade: '#9fc2df', snowline: 0.5 },
        { base: 0.34, amp: 0.12, freq: 4.1, seed: 12, lit: '#e8f5fc', mid: '#a7c8e4', shade: '#7299c1', snowline: 0.35 },
        { base: 0.42, amp: 0.08, freq: 3.2, seed: 97, lit: '#b6d6e8', mid: '#7ea7c8', shade: '#4f7fa6', snowline: 0.15, forest: '#3d6a8a' },
      ],
      mist: { from: 0.3, to: 0.53, color: '#e1f5ff' },
    },
    light: {
      sun: { color: 0xfff1d6, intensity: 0.52, position: [7, 10, -4] },
      sky: { color: 0xe2f0ff, ground: 0x8ea9d8, intensity: 0.68 },
    },
    fog: { color: 0xe1f5ff, near: 72, far: 245 },
    snow: {
      groomed: 0xf6faff,
      ice: 0x7fd4f2,
      powder: 0xdbe8f8,
      offPiste: 0xb9d2ee,
      edgeLine: 0x9cc9e6,
      grain: 0.035,
      corduroy: 0.022,
    },
    trail: 0x8ea3c2,
    shadow: { color: 0x47689c, opacity: 0.2 },
    palette: {
      red: 0xf0303c,
      blue: 0x1a5ef0,
      orange: 0xff5a22,
      navy: 0x162e4b,
      white: 0xffffff,
      teal: 0x1cc6ab,
      bark: 0x4a3a3f,
      pine: [0x173d55, 0x1f4f63, 0x286172],
      pineSnow: 0xeaf6ff,
      rock: 0x5d6f85,
      pole: 0x29466a,
    },
  },
  comet: {
    sky: {
      stops: [
        [0, '#2a5fc4'],
        [0.5, '#7fc8f4'],
        [0.84, '#dff2ff'],
        [1, '#ffe6f0'],
      ],
      horizon: 0.5,
      sun: { x: 0.8, y: 0.14, size: 0.042, color: '#fffdf3', glow: '#ffe7c4' },
      comet: { x: 0.24, y: 0.12, length: 0.22, angle: 0.42, color: '#fff6d8' },
      clouds: { color: '#ffffff', count: 5, alpha: 0.4, band: [0.12, 0.28] },
      ridges: [
        { base: 0.26, amp: 0.17, freq: 4.4, seed: 5, lit: '#f6f4ff', mid: '#cfd2f2', shade: '#9ea6dc', snowline: 0.5 },
        { base: 0.34, amp: 0.12, freq: 3.6, seed: 77, lit: '#e2e6fb', mid: '#a3acde', shade: '#7278c0', snowline: 0.3 },
        { base: 0.42, amp: 0.07, freq: 2.7, seed: 31, lit: '#b8c4ec', mid: '#8a92cf', shade: '#5c5fa8', snowline: 0.12, forest: '#4c5799' },
      ],
      mist: { from: 0.3, to: 0.53, color: '#e4efff' },
    },
    light: {
      sun: { color: 0xfff0dc, intensity: 0.52, position: [7, 10, -4] },
      sky: { color: 0xe8ebff, ground: 0x9a9fe0, intensity: 0.68 },
    },
    fog: { color: 0xe4efff, near: 72, far: 245 },
    snow: {
      groomed: 0xf7f8ff,
      ice: 0x6fd2f5,
      powder: 0xdfe2fa,
      offPiste: 0xc3c8ef,
      edgeLine: 0xb4bdf0,
      grain: 0.04,
      corduroy: 0.02,
    },
    trail: 0x9198cc,
    shadow: { color: 0x4c4f9c, opacity: 0.22 },
    palette: {
      gold: 0xffbc18,
      goldDeep: 0xe96014,
      ink: 0x232450,
      coral: 0xff3158,
      teal: 0x00eacf,
      violet: 0x5924eb,
      lilac: 0x6255fe,
      cream: 0xfffcde,
      orange: 0xff5022,
      navy: 0x162e4b,
      white: 0xffffff,
      bark: 0x4a3a52,
      pine: [0x1d3a60, 0x254a70, 0x2e5a80],
      pineSnow: 0xeef0ff,
      rock: 0x5e6390,
      pole: 0x2c3168,
    },
  },
}

// Resolve a theme name or { base, ...overrides } into a full theme object.
export function resolveTheme(spec) {
  if (typeof spec === 'string') return themes[spec]
  const base = themes[spec.base || 'alpineDay']
  const merged = {}
  for (const k of new Set([...Object.keys(base), ...Object.keys(spec)])) {
    if (k === 'base') continue
    const a = base[k],
      b = spec[k]
    merged[k] =
      b && typeof b === 'object' && !Array.isArray(b) ? { ...a, ...b } : b ?? a
  }
  return merged
}
