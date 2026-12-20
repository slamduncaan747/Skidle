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
