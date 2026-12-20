// Who the opponents are: a name, a jacket colour and a riding style.
// Every number a bot uses to drive comes from its skill (0 = first day on
// skis, 1 = podium) plus a little personal variation, so no two ride alike.
import { seededRandom, gaussianFrom } from './Random.mjs'
import { loadoutSlots, loadoutSwatches, normalizeLoadout } from '../character/Loadout.mjs'

const HANDLE_FIRST = [
  'powder', 'carve', 'alpine', 'mogul', 'snow', 'frost', 'glacier', 'ridge',
  'summit', 'slope', 'chairlift', 'gondola', 'avalanche', 'blizzard', 'icicle',
  'pine', 'tele', 'piste', 'corduroy', 'apres', 'blue', 'black', 'edge', 'fall',
  'fresh', 'gnar', 'pow', 'storm', 'white', 'tuck', 'gate', 'slalom', 'ski',
]
const HANDLE_SECOND = [
  'hound', 'queen', 'king', 'rider', 'ripper', 'fox', 'wolf', 'goat', 'bunny',
  'pilot', 'chaser', 'monkey', 'otter', 'lynx', 'bandit', 'ghost', 'dancer',
  'shredder', 'surfer', 'line', 'bear', 'hawk', 'yeti', 'kid', 'sloth', 'llama',
]
const GIVEN = [
  'anna', 'ben', 'chloe', 'dan', 'elsa', 'finn', 'greta', 'hugo', 'ines', 'jonas',
  'kai', 'lena', 'max', 'nora', 'oskar', 'pia', 'quinn', 'rosa', 'sven', 'tess',
  'ulla', 'vic', 'wes', 'yuki', 'zoe', 'mateo', 'aiko', 'lars', 'mila', 'noah',
  'emma', 'leo', 'sofia', 'theo', 'ava', 'luca', 'maja', 'jules', 'remy', 'sana',
]
const REGIONS = [
  'CH', 'AT', 'FR', 'IT', 'NO', 'SE', 'US', 'CA', 'DE', 'JP', 'NZ', 'GB', 'FI',
  'SI', 'AU', 'CZ', 'PL', 'ES', 'NL', 'KR', 'CL', 'AR', 'IS', 'SK',
]
const JACKETS = [
  0x2563eb, 0x16a34a, 0xdb2777, 0x7c3aed, 0xfacc15, 0x0d9488, 0xdc2626,
  0x0ea5e9, 0x84cc16, 0x14b8a6, 0x9333ea, 0x78350f, 0xe11d48, 0x65a30d,
  0x111827, 0xf5f5f4, 0xa16207, 0x4f46e5,
]

function pickFrom(rand, list) {
  return list[Math.floor(rand() * list.length)]
}

// Gamer handles in a handful of real-world styles.
export function handleFor(rand) {
  const style = rand()
  const num = () => String(Math.floor(rand() * (rand() < 0.5 ? 100 : 2000)))
  const cap = (s) => s[0].toUpperCase() + s.slice(1)
  if (style < 0.3) return pickFrom(rand, HANDLE_FIRST) + '_' + pickFrom(rand, HANDLE_SECOND)
  if (style < 0.5) return cap(pickFrom(rand, HANDLE_FIRST)) + cap(pickFrom(rand, HANDLE_SECOND)) + (rand() < 0.5 ? num() : '')
  if (style < 0.72) return pickFrom(rand, GIVEN) + (rand() < 0.5 ? '.' : '') + pickFrom(rand, GIVEN)[0] + (rand() < 0.6 ? num() : '')
  if (style < 0.88) return cap(pickFrom(rand, GIVEN)) + pickFrom(rand, ['Skis', 'OnSnow', 'Rips', 'Carves', '_ski', 'Pow'])
  return pickFrom(rand, HANDLE_FIRST).slice(0, 3) + pickFrom(rand, GIVEN) + num()
}

// Typical daily-game skill spread: many casual players, a solid middle, a few aces.
export function sampleSkill(rand) {
  const r = rand()
  if (r < 0.07) return 0.85 + rand() * 0.15
  if (r < 0.45) return 0.5 + rand() * 0.38
  return Math.max(0, Math.min(0.55, 0.3 + gaussianFrom(rand) * 0.15))
}

/**
 * Build a persona. `skill` in [0, 1]. Options override any derived field.
 * All lengths in metres, times in 60 Hz ticks, speeds in m/s.
 */
export function makePersona(seed, skill, overrides = {}) {
  const rand = seededRandom(seed)
  const s = Math.max(0, Math.min(1, skill))
  const lerp = (a, b) => a + (b - a) * s
  const vary = (amount) => 1 + (rand() * 2 - 1) * amount
  const persona = {
    seed,
    skill: s,
    name: handleFor(rand),
    region: pickFrom(rand, REGIONS),
    color: pickFrom(rand, JACKETS),
    // Perception and timing
    interval: Math.max(1, Math.round(lerp(5, 1.6) * vary(0.2))), // ticks between input decisions
    delay: Math.max(1, Math.round(lerp(9, 2) * vary(0.2))), // reaction lag in ticks
    look: lerp(7.2, 8.6) * vary(0.08), // aim distance ahead
    deadband: lerp(0.075, 0.022) * vary(0.2), // heading error tolerated before steering (rad)
    wobble: lerp(0.9, 0.12) * vary(0.3), // wandering of the aim point (m)
    // Speed management
    tuckTolerance: lerp(0.04, 0.34) * vary(0.15), // line slope still ridden in a tuck
    tuckHorizon: lerp(2.4, 0.75) * vary(0.15), // seconds of line checked before tucking
    comfort: lerp(17, 45) * vary(0.1), // speed that starts nervous braking before turns
    pumps: rand() < lerp(0.1, 0.97), // knows to tuck over roller crests
    hops: rand() < 0.14, // likes air on the rollers
    // Technique: release between turns to link them instead of skidding
    links: rand() < lerp(0.05, 1.1),
    release: Math.round(4 + rand() * 3), // ticks of flat skis between linked turns
    // Mistakes per gate approach
    mistakeRate: lerp(0.42, 0.025) * vary(0.3),
    line: {
      margin: lerp(2.6, 1.05) * vary(0.12),
      cut: Math.round(lerp(2, 30) * vary(0.25)), // how tight the line is pulled
      edge: lerp(3, 1.4) * vary(0.15), // distance kept from the lane edge
      clearance: lerp(2.2, 1.25) * vary(0.1), // distance kept from trees
      smooth: lerp(9, 5),
      exit: lerp(70, 40) * vary(0.2),
      powder: rand() < lerp(0.3, 0.02), // wanders into the powder glade
      pads: rand() < lerp(0.1, 1), // aims for boost pads
      bias: gaussianFrom(rand) * 0.9, // rides a little left or right of the line
    },
  }
  persona.loadout = outfitFor(rand, persona.color)
  // Hill sense, drawn last so older fields keep their values for a seed.
  persona.bumps = rand() < lerp(0.25, 1.05) // stands up through the moguls
  persona.line.bonus = rand() < lerp(0.02, 1.1) // goes out of the way for bonus gates
  return Object.assign(persona, overrides, {
    line: { ...persona.line, ...(overrides.line ?? {}) },
  })
}

const personaHex = (n) => '#' + n.toString(16).padStart(6, '0')

// A full outfit for the character rig: jacket in the persona's colour, the
// rest from the locker's swatches, so rivals look like other players.
export function outfitFor(rand, jacket) {
  const parts = {}
  for (const [slot, options] of Object.entries(loadoutSlots)) parts[slot] = pickFrom(rand, options)
  const pick = (group) => pickFrom(rand, loadoutSwatches[group])
  const pants = pick('pants')
  return normalizeLoadout({
    colors: {
      jacket: personaHex(jacket),
      accent: pickFrom(rand, ['#f8fafc', '#ffedc4', '#111827', '#facc15']),
      pants,
      helmet: pick('helmet'),
      lens: pickFrom(rand, ['#0284c7', '#f59e0b', '#7c3aed', '#111827', '#e11d48']),
      gloves: rand() < 0.5 ? pants : '#111827',
      boots: rand() < 0.5 ? pants : '#f8fafc',
      skis: pick('skis'),
      poles: rand() < 0.5 ? '#cbd5e1' : '#111827',
    },
    parts,
    bib: Math.floor(rand() * 100),
  })
}

// Personas spanning the whole skill range for a field of `count` opponents.
export function makeField(seed, count) {
  const rand = seededRandom(seed)
  const field = []
  const names = new Set()
  for (let i = 0; i < count; i++) {
    const p = makePersona(Math.floor(rand() * 2 ** 32), sampleSkill(rand))
    while (names.has(p.name)) p.name += Math.floor(rand() * 10)
    names.add(p.name)
    field.push(p)
  }
  return field
}
