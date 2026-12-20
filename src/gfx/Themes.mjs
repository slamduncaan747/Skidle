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
      coral: 0xe8483f,
      cream: 0xfff6e4,
      ink: 0x22324a,
      lip: 0xe3edf8,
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

// Backcountry variations on the alpine day: same snow and props, new light.
const alpinePalette = themes.alpineDay.palette
themes.dusk = {
  ...themes.alpineDay,
  sky: {
    stops: [
      [0, '#3b3f7a'],
      [0.45, '#b77aa0'],
      [0.8, '#f4b48c'],
      [1, '#ffe2b8'],
    ],
    horizon: 0.5,
    sun: { x: 0.2, y: 0.42, size: 0.05, color: '#fff1d0', glow: '#ffb27a' },
    clouds: { color: '#ffd9c2', count: 6, alpha: 0.45, band: [0.12, 0.32] },
    ridges: [
      { base: 0.27, amp: 0.15, freq: 4.7, seed: 52, lit: '#ffd7c4', mid: '#c59ab6', shade: '#7c6a9c', snowline: 0.5 },
      { base: 0.35, amp: 0.11, freq: 3.9, seed: 18, lit: '#e9b8b8', mid: '#9a7ca6', shade: '#5c5788', snowline: 0.3 },
      { base: 0.43, amp: 0.07, freq: 3, seed: 64, lit: '#a88ba8', mid: '#715f8a', shade: '#4a4670', snowline: 0.12, forest: '#3c3d63' },
    ],
    mist: { from: 0.3, to: 0.53, color: '#f3d4cc' },
  },
  light: {
    sun: { color: 0xffc9a0, intensity: 0.6, position: [-8, 5, -6] },
    sky: { color: 0xe9d4e6, ground: 0x7c6f9e, intensity: 0.6 },
  },
  fog: { color: 0xf0d4cf, near: 60, far: 230 },
  snow: { ...themes.alpineDay.snow, groomed: 0xfbf1f0, powder: 0xe7dcea, offPiste: 0xc9b9d6, edgeLine: 0xc6a9c4, ice: 0x8fc9e6 },
  shadow: { color: 0x5a4a86, opacity: 0.26 },
  palette: { ...alpinePalette, pine: [0x23384f, 0x2b4357, 0x344c5c], pineSnow: 0xfbeef0, rock: 0x6a6280 },
}
themes.storm = {
  ...themes.alpineDay,
  sky: {
    stops: [
      [0, '#7f8fa3'],
      [0.6, '#c3ccd6'],
      [1, '#e6eaef'],
    ],
    horizon: 0.5,
    clouds: { color: '#eef2f6', count: 12, alpha: 0.7, band: [0.05, 0.35] },
    ridges: [
      { base: 0.3, amp: 0.12, freq: 4.2, seed: 8, lit: '#dfe5ec', mid: '#c4ccd6', shade: '#a9b4c1', snowline: 0.5 },
      { base: 0.4, amp: 0.08, freq: 3.1, seed: 44, lit: '#cbd3dc', mid: '#b2bcc8', shade: '#97a3b2', snowline: 0.2, forest: '#8996a6' },
    ],
    mist: { from: 0.25, to: 0.5, color: '#dfe4ea' },
  },
  light: {
    sun: { color: 0xf2f4f8, intensity: 0.32, position: [3, 10, -2] },
    sky: { color: 0xeef1f5, ground: 0xa3adbd, intensity: 0.85 },
  },
  // Close fog: you read the line from the flags, not the horizon.
  fog: { color: 0xdfe4ea, near: 26, far: 120 },
  snow: { ...themes.alpineDay.snow, groomed: 0xf4f6f9, powder: 0xe3e8ef, offPiste: 0xcdd5e0, edgeLine: 0xa8b6c8, ice: 0x9fc7dc },
  shadow: { color: 0x6b7a90, opacity: 0.14 },
  palette: { ...alpinePalette, pine: [0x2a3b45, 0x33464f, 0x3c5059], pineSnow: 0xf4f7fa, rock: 0x6c7684 },
}
themes.night = {
  ...themes.alpineDay,
  sky: {
    stops: [
      [0, '#08122b'],
      [0.6, '#1c2f5a'],
      [1, '#3d5486'],
    ],
    horizon: 0.5,
    stars: { count: 260, color: '#ffffff', band: 0.42 },
    sun: { x: 0.78, y: 0.14, size: 0.03, color: '#f3f6ff', glow: '#9fb6ff' },
    ridges: [
      { base: 0.28, amp: 0.15, freq: 4.9, seed: 31, lit: '#7d93c4', mid: '#4f6596', shade: '#33466f', snowline: 0.5 },
      { base: 0.36, amp: 0.11, freq: 3.7, seed: 90, lit: '#5d74a6', mid: '#3c5180', shade: '#283a60', snowline: 0.3 },
      { base: 0.44, amp: 0.07, freq: 2.8, seed: 7, lit: '#41578a', mid: '#2e4170', shade: '#1f2e52', snowline: 0.1, forest: '#18254a' },
    ],
    mist: { from: 0.32, to: 0.53, color: '#2c4170' },
  },
  light: {
    sun: { color: 0xbfd0ff, intensity: 0.42, position: [6, 9, -3] },
    sky: { color: 0x9cb2e6, ground: 0x2c3c6e, intensity: 0.62 },
  },
  fog: { color: 0x2c4170, near: 55, far: 200 },
  snow: { ...themes.alpineDay.snow, groomed: 0xdfe8fb, powder: 0xc7d3ee, offPiste: 0x8597c4, edgeLine: 0x7f93c9, ice: 0x6d9ccc },
  shadow: { color: 0x101a3a, opacity: 0.3 },
  palette: { ...alpinePalette, pine: [0x14243d, 0x1a2c48, 0x203452], pineSnow: 0xd6e2fb, rock: 0x47557a, lip: 0xcfdaf3 },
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
