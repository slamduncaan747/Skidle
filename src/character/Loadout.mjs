// Cosmetic loadouts. Plain JSON so they can be saved, shared or authored by tools.

export const loadoutSlots = Object.freeze({
  headwear: ['helmet', 'beanie', 'flaps'],
  eyewear: ['goggles', 'visor', 'none'],
  top: ['jacket', 'suit', 'vest'],
  back: ['pack', 'scarf', 'none'],
  skis: ['race', 'twin', 'powder'],
  poles: ['standard', 'none'],
})

export const loadoutColors = Object.freeze([
  'jacket',
  'accent',
  'pants',
  'helmet',
  'lens',
  'gloves',
  'boots',
  'skis',
  'poles',
])

// Swatches offered by the locker, per colour slot group.
export const loadoutSwatches = Object.freeze({
  jacket: ['#ff5315', '#e11d48', '#facc15', '#22c55e', '#0ea5e9', '#7c3aed', '#f8fafc', '#111827'],
  pants: ['#1e293b', '#0f172a', '#334155', '#7c2d12', '#1d4ed8', '#e2e8f0'],
  helmet: ['#172a48', '#f8fafc', '#111827', '#dc2626', '#f59e0b', '#10b981'],
  skis: ['#0f172a', '#ef4444', '#f8fafc', '#38bdf8', '#a3e635', '#f472b6'],
})

export const loadoutPresets = Object.freeze({
  summit: {
    name: 'Summit',
    colors: {
      jacket: '#ff5315',
      accent: '#ffedc4',
      pants: '#1e293b',
      helmet: '#172a48',
      lens: '#0284c7',
      gloves: '#1e293b',
      boots: '#1e293b',
      skis: '#0f172a',
      poles: '#cbd5e1',
    },
    parts: { headwear: 'helmet', eyewear: 'goggles', top: 'jacket', back: 'pack', skis: 'race', poles: 'standard' },
    bib: 0,
  },
  racer: {
    name: 'Racer',
    colors: {
      jacket: '#e11d48',
      accent: '#f8fafc',
      pants: '#e11d48',
      helmet: '#f8fafc',
      lens: '#f59e0b',
      gloves: '#111827',
      boots: '#f8fafc',
      skis: '#ef4444',
      poles: '#111827',
    },
    parts: { headwear: 'helmet', eyewear: 'visor', top: 'suit', back: 'none', skis: 'race', poles: 'standard' },
    bib: 7,
  },
  glade: {
    name: 'Glade',
    colors: {
      jacket: '#22c55e',
      accent: '#facc15',
      pants: '#334155',
      helmet: '#f59e0b',
      lens: '#7c3aed',
      gloves: '#facc15',
      boots: '#334155',
      skis: '#a3e635',
      poles: '#f8fafc',
    },
    parts: { headwear: 'beanie', eyewear: 'goggles', top: 'vest', back: 'scarf', skis: 'powder', poles: 'standard' },
    bib: 0,
  },
})

const loadoutHex = /^#[0-9a-f]{6}$/i

// Fill gaps and drop unknown values so old or hand-edited loadouts never break the rig.
export function normalizeLoadout(raw) {
  const base = loadoutPresets.summit
  const src = raw && typeof raw === 'object' ? raw : {}
  const colors = {},
    parts = {}
  for (const k of loadoutColors) {
    const v = src.colors?.[k]
    colors[k] = typeof v === 'string' && loadoutHex.test(v) ? v.toLowerCase() : base.colors[k]
  }
  for (const [k, options] of Object.entries(loadoutSlots)) {
    const v = src.parts?.[k]
    parts[k] = options.includes(v) ? v : base.parts[k]
  }
  const bib = Number.isInteger(src.bib) && src.bib >= 0 && src.bib <= 99 ? src.bib : 0
  return { version: 1, colors, parts, bib }
}

export function cycleLoadoutPart(loadout, slot, step = 1) {
  const options = loadoutSlots[slot]
  const i = options.indexOf(loadout.parts[slot])
  const next = options[(i + step + options.length) % options.length]
  return normalizeLoadout({ ...loadout, parts: { ...loadout.parts, [slot]: next } })
}

const loadoutKey = 'skiddle.v1.loadout'
export function readLoadout(storage) {
  try {
    return normalizeLoadout(JSON.parse(storage.getItem(loadoutKey)))
  } catch {
    return normalizeLoadout(null)
  }
}
export function writeLoadout(storage, loadout) {
  try {
    storage.setItem(loadoutKey, JSON.stringify(normalizeLoadout(loadout)))
  } catch {}
}
