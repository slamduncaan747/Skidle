// A theme is the full look of a level: sky, light, fog, snow and palette.
// Level art picks one by name and may override any field. Palettes use
// natural, muted materials (timber, cloth, granite, spruce) for a quiet
// backcountry feel. Props fall back to alpineDay's palette for missing keys.

const naturalPalette = {
  red: 0xc04a3e,
  blue: 0x3f6c9e,
  orange: 0xd5793c,
  navy: 0x3b3a3c,
  white: 0xf4efe4,
  cream: 0xece2cc,
  teal: 0x5f9278,
  sage: 0x6f9c86,
  gold: 0xd2a04a,
  goldDeep: 0x9c6f2d,
  coral: 0xc04a3e,
  ink: 0x4b3a2e,
  bark: 0x5a4434,
  wood: 0x8d6b4b,
  woodDark: 0x5e4633,
  rope: 0x6e5a44,
  window: 0xffcf7a,
  pine: [0x2c4b40, 0x335546, 0x3c604e, 0x2a4640],
  pineSnow: 0xf5f8fb,
  rock: 0x8b8987,
  ice: 0xc6dce8,
  pole: 0xcdb37a,
  lane: 0xe2ecf4,
  laneLine: 0xcfdde9,
  lip: 0xe3edf8,
  bunting: [0xc04a3e, 0xd2a04a, 0xece2cc, 0x3f6c9e, 0x6f9c86],
}

export const themes = {
  // Clear late-morning light on a quiet valley.
  alpineDay: {
    sky: {
      stops: [
        [0, '#4f93cf'],
        [0.5, '#9fcbea'],
        [0.84, '#dde9f1'],
        [1, '#f1ece4'],
      ],
      horizon: 0.5,
      sun: { x: 0.81, y: 0.13, size: 0.032, color: '#fffdf6', glow: '#fff3dc' },
      clouds: { color: '#ffffff', count: 9, alpha: 0.55, band: [0.08, 0.3] },
      ridges: [
        { base: 0.27, amp: 0.15, freq: 5.3, seed: 341, lit: '#f8f9fb', mid: '#d3dbe4', shade: '#a2afc0', snowline: 0.55, rock: '#8f939c' },
        { base: 0.34, amp: 0.11, freq: 4.1, seed: 12, lit: '#e8edf1', mid: '#a9b5c1', shade: '#7c8897', snowline: 0.35, rock: '#6f7480', trees: '#4d6463' },
        { base: 0.42, amp: 0.07, freq: 3.2, seed: 97, lit: '#c8d4d8', mid: '#7f9598', shade: '#566d6c', snowline: 0.15, forest: '#405651', trees: '#36494a' },
      ],
      mist: { from: 0.3, to: 0.53, color: '#e6edf1' },
    },
    light: {
      sun: { color: 0xfff1dc, intensity: 0.5, position: [7, 10, -4] },
      sky: { color: 0xe4eef8, ground: 0x93a3bf, intensity: 0.68 },
    },
    fog: { color: 0xe6edf1, near: 70, far: 245 },
    snow: {
      groomed: 0xf8fafc,
      ice: 0xcfdfe9,
      powder: 0xf2f5f9,
      offPiste: 0xe3eaf2,
      edgeLine: 0xe8eef4,
      grain: 0.03,
      corduroy: 0.006,
    },
    shadow: { color: 0x5a6d8a, opacity: 0.2 },
    palette: naturalPalette,
  },
  // Low, warm afternoon sun and long shadows over a high pass.
  goldenHour: {
    sky: {
      stops: [
        [0, '#5d8fc6'],
        [0.48, '#a9c5df'],
        [0.8, '#ecdccb'],
        [1, '#f5cfa8'],
      ],
      horizon: 0.5,
      sun: { x: 0.8, y: 0.2, size: 0.034, color: '#fff7e6', glow: '#ffd9a6' },
      clouds: { color: '#fff1e2', count: 8, alpha: 0.5, band: [0.1, 0.3] },
      ridges: [
        { base: 0.26, amp: 0.17, freq: 4.4, seed: 5, lit: '#fbefe2', mid: '#d9c9c6', shade: '#9f97ab', snowline: 0.55, rock: '#94868a' },
        { base: 0.34, amp: 0.12, freq: 3.6, seed: 77, lit: '#efdfd4', mid: '#b2a4ac', shade: '#857c92', snowline: 0.33, rock: '#776a72', trees: '#54595f' },
        { base: 0.42, amp: 0.07, freq: 2.7, seed: 31, lit: '#d6cbc6', mid: '#8b8a8f', shade: '#5f6168', snowline: 0.12, forest: '#454c4d', trees: '#3a4142' },
      ],
      mist: { from: 0.3, to: 0.53, color: '#efe4dc' },
    },
    light: {
      sun: { color: 0xffe8c8, intensity: 0.5, position: [9, 9, -5] },
      sky: { color: 0xeef0f8, ground: 0x9fa3bd, intensity: 0.7 },
    },
    fog: { color: 0xefe4dc, near: 70, far: 245 },
    snow: {
      groomed: 0xfbfaf9,
      ice: 0xd2dde6,
      powder: 0xf6f4f4,
      offPiste: 0xe9e8ef,
      edgeLine: 0xf0ebec,
      grain: 0.03,
      corduroy: 0.006,
    },
    shadow: { color: 0x5d5f8a, opacity: 0.22 },
    palette: naturalPalette,
  },
}
// Older level data names the Comet Pass look "comet".
themes.comet = themes.goldenHour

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
