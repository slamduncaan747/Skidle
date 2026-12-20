import {
  cycleLoadoutPart,
  loadoutPresets,
  loadoutSwatches,
  normalizeLoadout,
} from '../character/Loadout.mjs'

const lockerLabels = {
  headwear: { helmet: 'Helmet', beanie: 'Beanie', flaps: 'Ear flaps' },
  eyewear: { goggles: 'Goggles', visor: 'Visor', none: 'None' },
  top: { jacket: 'Jacket', suit: 'Race suit', vest: 'Vest' },
  back: { pack: 'Pack', scarf: 'Scarf', none: 'None' },
  skis: { race: 'Race', twin: 'Twin tip', powder: 'Powder' },
  poles: { standard: 'Poles', none: 'No poles' },
}

function cycleSwatch(loadout, key, step) {
  const list = loadoutSwatches[key]
  const i = list.indexOf(loadout.colors[key])
  const next = list[(i + step + list.length) % list.length]
  return normalizeLoadout({ ...loadout, colors: { ...loadout.colors, [key]: next } })
}

function presetName(loadout) {
  const same = JSON.stringify(loadout)
  for (const preset of Object.values(loadoutPresets))
    if (JSON.stringify(normalizeLoadout(preset)) === same) return preset.name
  return 'Custom'
}

// Small cosmetic picker. Calls onChange with a normalised loadout after every tap.
export function createLocker(panel, initial, onChange) {
  let loadout = normalizeLoadout(initial)
  const presets = Object.values(loadoutPresets)
  const rows = [
    {
      show: () => presetName(loadout),
      step(s) {
        const i = presets.findIndex((p) => p.name === presetName(loadout))
        const at = i < 0 ? (s > 0 ? 0 : presets.length - 1) : (i + s + presets.length) % presets.length
        return normalizeLoadout(presets[at])
      },
      label: 'style',
    },
    ...[
      ['Jacket', 'jacket'],
      ['Pants', 'pants'],
      ['Hat', 'helmet'],
      ['Ski colour', 'skis'],
    ].map(([name, key]) => ({
      show: () => name,
      swatch: () => loadout.colors[key],
      step: (s) => cycleSwatch(loadout, key, s),
      label: name.toLowerCase(),
    })),
    ...Object.keys(lockerLabels).map((slot) => ({
      show: () => lockerLabels[slot][loadout.parts[slot]],
      step: (s) => cycleLoadoutPart(loadout, slot, s),
      label: slot,
    })),
    {
      show: () => (loadout.bib ? 'Bib #' + loadout.bib : 'No bib'),
      step: (s) => normalizeLoadout({ ...loadout, bib: (loadout.bib + s * 7 + 100) % 100 }),
      label: 'bib',
    },
  ]
  panel.textContent = ''
  const refreshers = rows.map((row) => {
    const cell = document.createElement('div')
    cell.className = 'pick'
    const prev = document.createElement('button')
    const next = document.createElement('button')
    const text = document.createElement('div')
    prev.textContent = '‹'
    next.textContent = '›'
    prev.setAttribute('aria-label', 'Previous ' + row.label)
    next.setAttribute('aria-label', 'Next ' + row.label)
    const step = (s) => {
      loadout = row.step(s)
      refresh()
      onChange(loadout)
    }
    prev.onclick = () => step(-1)
    next.onclick = () => step(1)
    cell.append(prev, text, next)
    panel.append(cell)
    return () => {
      text.textContent = row.show()
      if (row.swatch) {
        text.className = 'swatch'
        text.style.setProperty('--swatch', row.swatch())
      }
    }
  })
  function refresh() {
    refreshers.forEach((f) => f())
  }
  refresh()
}
