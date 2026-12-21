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
  larch: [0xd39a3a, 0xc6862e, 0xdcae4e, 0xb9772a],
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

// Light snowfall in the storm.
themes.storm.weather = { count: 1400, fall: 3.2, drift: 1.6, size: 0.08, opacity: 0.8 }

// First light: the peaks glow pink while the valley is still blue.
themes.sunrise = {
  ...themes.alpineDay,
  sky: {
    stops: [
      [0, '#6c86c4'],
      [0.45, '#e9a6a0'],
      [0.8, '#f7cfa4'],
      [1, '#fbe6c8'],
    ],
    horizon: 0.5,
    sun: { x: 0.2, y: 0.36, size: 0.04, color: '#fff4dc', glow: '#ffbe8a' },
    clouds: { color: '#ffd9c4', count: 7, alpha: 0.6, band: [0.12, 0.3] },
    ridges: [
      { base: 0.27, amp: 0.16, freq: 4.8, seed: 61, lit: '#ffd6c4', mid: '#d8a6b2', shade: '#8e7aa6', snowline: 0.55, rock: '#8a6f86' },
      { base: 0.35, amp: 0.11, freq: 3.9, seed: 14, lit: '#f1c2b8', mid: '#b28aa2', shade: '#6e6690', snowline: 0.34, rock: '#6d5a76', trees: '#4b4d6a' },
      { base: 0.43, amp: 0.07, freq: 3, seed: 88, lit: '#cfb0b6', mid: '#86799a', shade: '#565878', snowline: 0.12, forest: '#3f4660', trees: '#363d56' },
    ],
    mist: { from: 0.3, to: 0.53, color: '#f3d6cc' },
  },
  light: {
    sun: { color: 0xffd2b0, intensity: 0.55, position: [-9, 6, -6] },
    sky: { color: 0xd9dcf4, ground: 0x8a86b0, intensity: 0.66 },
  },
  fog: { color: 0xf1d8d0, near: 65, far: 235 },
  snow: { ...themes.alpineDay.snow, groomed: 0xfdf3ef, powder: 0xf6ebec, offPiste: 0xe6d9e4, edgeLine: 0xeedcdc, ice: 0xb9d3ea },
  shadow: { color: 0x5b5a96, opacity: 0.26 },
  palette: { ...alpinePalette, pineSnow: 0xfff1ec, rock: 0x7f6f80 },
}

// Bluebird: the morning after a storm, deep blue sky and fresh snow.
themes.bluebird = {
  ...themes.alpineDay,
  sky: {
    stops: [
      [0, '#1f63b8'],
      [0.5, '#5e9fe0'],
      [0.85, '#c8e0f4'],
      [1, '#eef5fb'],
    ],
    horizon: 0.5,
    sun: { x: 0.72, y: 0.1, size: 0.03, color: '#ffffff', glow: '#fff8e6' },
    ridges: [
      { base: 0.26, amp: 0.18, freq: 5.6, seed: 404, lit: '#ffffff', mid: '#d9e6f2', shade: '#9fb6cf', snowline: 0.7, rock: '#7d8a9a' },
      { base: 0.35, amp: 0.11, freq: 4.2, seed: 27, lit: '#f2f7fb', mid: '#b5c8da', shade: '#7f97ae', snowline: 0.45, rock: '#66727f', trees: '#3e5a5a' },
      { base: 0.43, amp: 0.07, freq: 3.1, seed: 52, lit: '#d0dde3', mid: '#86a0a6', shade: '#556e70', snowline: 0.18, forest: '#3c5550', trees: '#30463f' },
    ],
    mist: { from: 0.32, to: 0.53, color: '#e9f1f7' },
  },
  light: {
    sun: { color: 0xfffaf0, intensity: 0.62, position: [6, 11, -3] },
    sky: { color: 0xdcebfb, ground: 0x8aa0c4, intensity: 0.64 },
  },
  fog: { color: 0xe9f1f7, near: 80, far: 260 },
  snow: { ...themes.alpineDay.snow, groomed: 0xffffff, powder: 0xf7fafd, offPiste: 0xe6eef6, ice: 0xbcd8ec },
  shadow: { color: 0x3f5f99, opacity: 0.26 },
  palette: alpinePalette,
}

// Polar night under the northern lights.
themes.aurora = {
  ...themes.night,
  sky: {
    ...themes.night.sky,
    stops: [
      [0, '#050b1e'],
      [0.55, '#0f2440'],
      [1, '#24456a'],
    ],
    stars: { count: 340, color: '#ffffff', band: 0.45, seed: 23 },
    sun: null,
    aurora: {
      seed: 9,
      bands: [
        { y: 0.2, amp: 0.04, waves: 1.6, tall: 0.16, alpha: 0.22, color: '#5cf2a6', top: '#7d6bff' },
        { y: 0.27, amp: 0.03, waves: 2.3, tall: 0.11, alpha: 0.16, color: '#45e0c0', top: '#4a7dff' },
      ],
    },
    ridges: [
      { base: 0.29, amp: 0.14, freq: 4.5, seed: 70, lit: '#6f9ab4', mid: '#456e8e', shade: '#2b4866', snowline: 0.55 },
      { base: 0.37, amp: 0.1, freq: 3.5, seed: 18, lit: '#4f7896', mid: '#345878', shade: '#223c5a', snowline: 0.3 },
      { base: 0.44, amp: 0.07, freq: 2.6, seed: 63, lit: '#36597a', mid: '#264463', shade: '#182f4a', snowline: 0.1, forest: '#132840' },
    ],
    mist: { from: 0.33, to: 0.53, color: '#1d3a58' },
  },
  light: {
    sun: { color: 0xb8f0dc, intensity: 0.42, position: [-4, 9, -5] },
    sky: { color: 0x9cc8e0, ground: 0x24406a, intensity: 0.66 },
  },
  fog: { color: 0x1d3a58, near: 55, far: 210 },
  snow: { ...themes.night.snow, groomed: 0xe2f2f6, powder: 0xcbe0ea, offPiste: 0x86a6c2, edgeLine: 0x7fa6c4, ice: 0x5fb7cc },
  shadow: { color: 0x0b1f33, opacity: 0.3 },
  palette: { ...themes.night.palette, pine: [0x11283a, 0x163044, 0x1c384c], pineSnow: 0xdcf0f4, ice: 0x8fd6e0 },
  weather: { count: 700, fall: 0.9, drift: 0.3, size: 0.06, opacity: 0.7 },
}

// A full blizzard: flat light, thick snow and fog that hides the next turn.
themes.blizzard = {
  ...themes.storm,
  sky: {
    ...themes.storm.sky,
    stops: [
      [0, '#6c7a8c'],
      [0.6, '#aab4c0'],
      [1, '#d4d9e0'],
    ],
    clouds: { color: '#e4e8ee', count: 16, alpha: 0.85, band: [0.02, 0.4] },
    mist: { from: 0.18, to: 0.46, color: '#cdd3db' },
  },
  light: {
    sun: { color: 0xe9edf3, intensity: 0.26, position: [2, 10, -1] },
    sky: { color: 0xe4e8ee, ground: 0x98a2b2, intensity: 0.9 },
  },
  fog: { color: 0xcdd3db, near: 16, far: 92 },
  snow: { ...themes.storm.snow, groomed: 0xeef1f5, powder: 0xdde2e9, offPiste: 0xc2cad5, edgeLine: 0x8e9db2 },
  shadow: { color: 0x67768c, opacity: 0.1 },
  weather: { count: 2600, fall: 5, drift: 5.5, size: 0.1, opacity: 0.9 },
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
