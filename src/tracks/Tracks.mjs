// The daily track pack. Every track is plain data for buildTrack (Track.mjs),
// so a level designer can write or tweak them directly. Distances (d) run
// downhill in metres; x and offsets are metres right of the lane centre.
//
// Each day has an easy, a medium and a hard track (see Daily.mjs). There are
// three tracks per tier, and every one is built around its own idea, with its
// own shape, sky and scenery, so no two play alike:
//   easy    Corduroy       giant sweeping turns; groomed strips reward the racing line
//           Rollercoaster  a rhythm of rollers to pump through gentle esses
//           Larch Woods    an open golden forest to weave through
//   medium  Kicker Canyon  a jump park in a steep canyon: an air at every straight
//           Frozen Lake    a frozen river: ice turns, frozen falls and an ice-pillar lake
//           Bobsled        a night gully of nonstop banked turns
//   hard    Knife Edge     a ridge in a blizzard: nothing either side, +2 s if you go over
//           Hairpin Wall   thirty switchbacks down a storm face: brake or skid into the rough
//           Crevasse Glacier  jump or bridge a crevasse at every straight, under the aurora
//
// These are races: no gates. Running wide drags you into the rough, trees cost
// a third of your speed, boulders stop you dead and a slow gap drops you in the pit.

export const tiers = ['easy', 'medium', 'hard']
// Kept for older callers: piste colour by `rating`.
export const difficulty = [
  ['Green', '#2f9d5b'],
  ['Blue', '#2f6fd0'],
  ['Red', '#d8453b'],
  ['Black', '#1d222b'],
  ['Double black', '#1d222b'],
  ['Extreme', '#1d222b'],
]

// Medal times in seconds: [gold, silver, bronze]. Gold beats our best test
// racer on its fastest line; silver and bronze are clean runs down the main line.
export const medalNames = ['Gold', 'Silver', 'Bronze']
export function medalFor(def, total) {
  const i = (def?.medals || []).findIndex((t) => total <= t)
  return i < 0 ? null : medalNames[i]
}

// Deterministic scatter for tree glades and boulder fields. Rows cross a lane
// every `every` metres and obstacles in a row sit at least `spacing` apart, so
// there is always a way through. Returns plain [d, offset, lane(, r)] rows.
function scatterRows(lane, from, to, { every = 14, span = 10, spacing = 5, seed = 1, r } = {}) {
  let s = seed
  const next = () => (s = (s * 16807) % 2147483647) / 2147483647
  const rows = []
  for (let d = from; d <= to; d += every * (0.8 + next() * 0.4))
    for (let x = -span + next() * spacing; x <= span; x += spacing * (1 + next() * 0.6))
      rows.push(r ? [Math.round(d), Math.round(x * 10) / 10 + 0, lane, r] : [Math.round(d), Math.round(x * 10) / 10 + 0, lane])
  return rows
}

// Alternating turns: knots every `every` metres swinging to each x in turn.
function swings(from, every, xs) {
  return xs.map((x, i) => [from + i * every, x])
}

// A jump line: each cell holds its line for `hold` metres (the jump sits at the
// start, so riders launch and land straight), then turns to the next line.
function jumpCells(from, cell, hold, xs) {
  const knots = []
  xs.forEach((x, i) => knots.push([from + i * cell, x], [from + i * cell + hold, x]))
  return knots
}

// ---------------------------------------------------------------- easy

export const corduroy = {
  id: 'corduroy',
  name: 'Corduroy',
  tier: 'easy',
  level: 1,
  rating: 0,
  medals: [52.7, 55, 60],
  tagline: 'Fresh corduroy on a wide sunny face: sixteen giant turns and a groomed strip at every apex',
  tip: 'Carve wide, then cut tight to the apex: the groomed strips there give you a burst of speed.',
  theme: 'alpineDay',
  seed: 201,
  length: 1420,
  half: 15,
  walls: 0.5,
  forest: 0.35,
  berms: 9,
  grade: [[0, 0.2], [400, 0.22], [900, 0.21]],
  path: [[0, 0], [60, 0], ...swings(130, 72, [26, -26, 26, -26, 25, -25, 26, -26, 25, -25, 26, -26, 24, -24, 22, -20]), [1290, 0], [1420, 0]],
  boosts: [
    [130, 9], [202, -9], [274, 9], [346, -9], [418, 9], [490, -9], [562, 9], [634, -9],
    [706, 9], [778, -9], [850, 9], [922, -9], [994, 9], [1066, -9], [1138, 9], [1210, -8],
  ],
  jumps: [{ d: 1350, height: 2, pop: 2.4 }],
  cabins: [[300, 58, 0.4], [700, -60, -0.3], [1100, 60, 0.2]],
  zones: [[130, 'Top Station'], [560, 'Upper Corduroy'], [1000, 'Lower Corduroy'], [1290, 'Last Turns'], [1420, 'Finish Kicker']],
}

export const rollercoaster = {
  id: 'rollercoaster',
  name: 'Rollercoaster',
  tier: 'easy',
  level: 2,
  rating: 0,
  medals: [40.2, 43.4, 48.4],
  tagline: 'Sunrise over a valley of rolling waves: pump every crest through gentle esses',
  tip: 'Tuck as you crest each roller to pump for speed. The Pond Cut skips the big bend on glassy ice.',
  theme: 'sunrise',
  seed: 211,
  length: 1400,
  half: 12,
  walls: 0.8,
  forest: 0.5,
  berms: 7,
  grade: [[0, 0.22], [500, 0.24], [1000, 0.22]],
  path: [
    [0, 0], [70, 0], ...swings(150, 80, [16, -16, 14, -18]), [470, 0], [540, 0], [620, 40], [720, 40], [800, 0], [860, 0],
    ...swings(940, 80, [16, -16, 14, -12]), [1270, 0], [1400, 0],
  ],
  lanes: [{ id: 'pond', name: 'Pond Cut', half: 5, ice: [[560, 790]], path: [[545, 0], [580, 1], [780, 1], [805, 0]] }],
  rollers: [
    { from: 80, to: 520, wave: 40, amp: 1.3 },
    { from: 540, to: 940, wave: 34, amp: 1.7 },
    { from: 960, to: 1330, wave: 46, amp: 1.5 },
  ],
  cabins: [[260, -48, 0.3], [820, 52, -0.4]],
  zones: [[540, 'Long Waves'], [960, 'Short Waves'], [1330, 'Big Waves'], [1400, 'Finish']],
}

export const larchWoods = {
  id: 'larch-woods',
  name: 'Larch Woods',
  tier: 'easy',
  level: 3,
  rating: 1,
  medals: [45.3, 48.3, 53.3],
  treeProp: 'larch',
  forestMix: ['larch', 0.75],
  tagline: 'An open forest of golden larches at dusk: weave between the trunks down a winding glade',
  tip: 'Look for the gaps, not the trees. The Thicket cuts the long bend, through the tightest trees in the wood.',
  theme: 'dusk',
  seed: 221,
  length: 1400,
  half: 14,
  walls: 0.7,
  forest: 0.95,
  berms: 6,
  grade: [[0, 0.23], [600, 0.25], [1100, 0.23]],
  path: [
    [0, 0], [80, 0], ...swings(170, 95, [18, -16, 20, -18]), [540, 0], [600, 0], [680, -42], [800, -42], [880, 0], [940, 0],
    ...swings(1030, 95, [18, -14]), [1230, 0], [1400, 0],
  ],
  lanes: [{ id: 'thicket', name: 'The Thicket', half: 6, path: [[605, 0], [640, 2], [840, 2], [875, 0]] }],
  trees: [
    ...scatterRows('main', 140, 1180, { every: 20, span: 11, spacing: 10.5, seed: 4 }),
    ...scatterRows('thicket', 650, 830, { every: 13, span: 4, spacing: 7.6, seed: 7 }),
  ],
  cabins: [[640, 48, 0.3]],
  zones: [[140, 'Trailhead'], [600, 'Open Larches'], [1180, 'Old Larches'], [1400, 'Clearing']],
}

// ---------------------------------------------------------------- medium

export const kickerCanyon = {
  id: 'kicker-canyon',
  name: 'Kicker Canyon',
  tier: 'medium',
  level: 4,
  rating: 2,
  medals: [49.3, 53.8, 58.8],
  tagline: 'A jump park between steep canyon walls: an air at every straight, a turn after every landing',
  tip: 'Line up straight before each lip: you cannot steer in the air. Big Gap skips the canyon bend, if you can clear it.',
  theme: 'goldenHour',
  seed: 231,
  length: 1560,
  half: 9,
  walls: 2.4,
  forest: 0.15,
  berms: 10,
  grade: [[0, 0.28], [500, 0.3], [1000, 0.28]],
  path: [[0, 0], ...jumpCells(60, 120, 72, [0, 18, -16, 14, -18, 0, -42, -42, 0, 12, -10, 0]), [1560, 0]],
  lanes: [{ id: 'biggap', name: 'Big Gap', half: 5, path: [[737, 0], [760, 0], [990, 0], [1015, 0]] }],
  jumps: [
    { d: 75, height: 1.6, pop: 1.8 },
    { d: 195, kind: 'drop', height: 3.5, run: 24 },
    { d: 315, height: 1.8, gap: 18, depth: 8, pop: 3 },
    { d: 435, offset: 4, width: 4, height: 1.6, pop: 1.6 },
    { d: 555, height: 2, pop: 2.2 },
    { d: 675, height: 1.8, gap: 20, depth: 8, pop: 3.2 },
    { d: 795, kind: 'drop', height: 4, run: 26 },
    { d: 915, offset: -4, width: 4, height: 1.6, pop: 1.6 },
    { d: 790, lane: 'biggap', height: 2.4, gap: 34, depth: 14, pop: 4 },
    { d: 1035, height: 1.8, gap: 22, depth: 9, pop: 3.4 },
    { d: 1155, height: 2.2, pop: 2.4 },
    { d: 1275, kind: 'drop', height: 4.5, run: 28 },
    { d: 1395, height: 1.8, gap: 24, depth: 10, pop: 3.6 },
  ],
  decor: [
    ['spire', 130, -22, { size: 12, width: 3.4 }], ['spire', 380, 26, { size: 14, width: 3 }],
    ['spire', 620, -24, { size: 11, width: 3.6 }], ['spire', 860, 24, { size: 13, width: 3.2 }],
    ['spire', 1100, -26, { size: 15, width: 3.4 }], ['spire', 1340, 24, { size: 12, width: 3 }],
  ],
  zones: [[180, 'Warm Up'], [540, 'Step Downs'], [900, 'Canyon Gaps'], [1260, 'Hips'], [1560, 'The Big Gap']],
}

export const frozenLake = {
  id: 'frozen-lake',
  name: 'Frozen Lake',
  tier: 'medium',
  level: 5,
  rating: 2,
  medals: [40.4, 42.8, 47.8],
  rockProp: 'serac',
  tagline: 'Down a frozen river on a bluebird day: ice turns, two frozen waterfalls and a lake of ice pillars',
  tip: 'Edges bite less on ice, so start each turn early. Pick a line through the lake pillars early. The river cracks open near the end. Something hides by the second waterfall.',
  theme: 'bluebird',
  seed: 241,
  length: 1500,
  half: [[0, 10], [560, 10], [600, 17], [900, 17], [940, 9], [1500, 9]],
  walls: 1.2,
  forest: 0.45,
  berms: 9,
  grade: [[0, 0.27], [560, 0.22], [940, 0.3]],
  path: [
    [0, 0], [60, 0], ...swings(120, 70, [20, -20, 18, -18, 20, -16]), [540, 0], [1000, 0],
    ...swings(1070, 65, [-20, 20, -18, 16]), [1330, 0], [1500, 0],
  ],
  lanes: [{ id: 'falls', name: 'Behind the Falls', half: 4, secret: true, ice: [[910, 995]], path: [[905, 8], [930, 22], [975, 22], [1000, 5]] }],
  ice: [[60, 560], [600, 900], [940, 1500]],
  rocks: [
    ...scatterRows('main', 630, 880, { every: 22, span: 13, spacing: 11, seed: 7, r: 1.2 }),
  ],
  jumps: [
    { d: 570, kind: 'drop', height: 3.5, run: 22 },
    { d: 950, kind: 'drop', height: 4, run: 26 },
    { d: 1380, height: 1.2, gap: 20, depth: 10, pop: 2.4, crevasse: true, bridges: [[3.5, 1.3]] },
  ],
  decor: [
    ['iceFall', 578, -14, { width: 7, tall: 7 }], ['iceFall', 578, 14, { width: 6, tall: 6 }],
    ['iceFall', 958, -14, { width: 8, tall: 8 }], ['iceFall', 945, 13, { width: 7, tall: 8 }],
  ],
  cabins: [[760, -48, 0.3]],
  zones: [[560, 'Frozen River'], [600, 'Upper Falls'], [940, 'The Lake'], [1330, 'Lower River'], [1500, 'The Crack']],
}

export const bobsled = {
  id: 'bobsled',
  name: 'Bobsled',
  tier: 'medium',
  level: 6,
  rating: 3,
  medals: [40.8, 43, 48],
  tagline: 'A deep gully at night with a banked turn every forty-five metres, all the way down',
  tip: 'Ride high on the banks and let them turn you. Fight them and you skid.',
  theme: 'night',
  seed: 251,
  length: 1450,
  half: 6.5,
  walls: 2.6,
  forest: 0.85,
  berms: 22,
  grade: [[0, 0.28], [400, 0.31], [900, 0.29]],
  path: [[0, 0], [60, 0], ...swings(105, 45, [11, -11, 12, -12, 11, -11, 13, -13, 12, -12, 11, -11, 13, -13, 12, -12, 11, -11, 13, -13, 12, -12, 11, -11, 12, -10, 8]), [1380, 0], [1450, 0]],
  ice: [[400, 700], [1000, 1260]],
  zones: [[400, 'Upper Run'], [700, 'Black Ice'], [1000, 'The Snake'], [1260, 'Ice Curves'], [1450, 'Finish']],
}

// ---------------------------------------------------------------- hard

export const knifeEdge = {
  id: 'knife-edge',
  name: 'Knife Edge',
  tier: 'hard',
  level: 7,
  rating: 4,
  medals: [42, 44.3, 49.3],
  tagline: 'A ridge in a blizzard with nothing either side: wiggle along the crest and fly the notches',
  tip: 'Past the red poles the mountain falls away and costs you two seconds. You can see about two turns ahead.',
  theme: 'blizzard',
  seed: 261,
  length: 1600,
  half: [[0, 8], [80, 8], [110, 4], [1600, 4]],
  walls: 1,
  forest: 0.3,
  berms: 6,
  grade: [[0, 0.36], [500, 0.33], [1000, 0.37]],
  path: [
    [0, 0], [90, 0], ...swings(140, 55, [7, -7, 8, -6, 7, -8, 6]), [520, 0], [600, 0],
    ...swings(650, 55, [-8, 7, -7, 8, -6, 7, -8]), [1030, 0], [1110, 0],
    ...swings(1200, 50, [6, -7, 6, -6, 7]), [1460, 0], [1600, 0],
  ],
  exposed: [[110, 1600]],
  ice: [[650, 1030]],
  jumps: [
    { d: 40, kind: 'drop', height: 4, run: 28 },
    { d: 545, height: 1.4, gap: 22, depth: 12, pop: 2.2 },
    { d: 1055, height: 1.4, gap: 24, depth: 12, pop: 2.2 },
    { d: 1500, height: 1.4, gap: 22, depth: 12, pop: 2.2 },
  ],
  decor: [['cairn', 100, 7], ['cairn', 600, -6], ['cairn', 1110, 6]],
  zones: [[110, 'Summit'], [540, 'First Crest'], [600, 'Notch'], [1050, 'Ice Crest'], [1110, 'Notch'], [1500, 'Last Crest'], [1600, 'Last Notch']],
}

export const hairpinWall = {
  id: 'hairpin-wall',
  name: 'Hairpin Wall',
  tier: 'hard',
  level: 8,
  rating: 4,
  medals: [47.3, 51.8, 56.8],
  tagline: 'Thirty switchbacks down a storm-lashed face, every one too tight to carve at full speed',
  tip: 'Brake before each hairpin or you skid out into the rough. The Chimney drops straight through the middle switchbacks, if you dare hold the speed.',
  theme: 'storm',
  seed: 271,
  length: 1700,
  half: [[0, 8], [80, 7], [1700, 7]],
  walls: 1.4,
  forest: 0.7,
  berms: 14,
  grade: [[0, 0.38], [600, 0.41], [1200, 0.39]],
  path: [[0, 0], [60, 0], ...swings(110, 54, [20, -19, 20, -19, 19, -20, 20, -19, 19, -20, 20, -19, 20, -19, 19, -20, 20, -19, 19, -20, 20, -19, 20, -19, 19, -18, 14, -10]), [1680, 0], [1700, 0]],
  ice: [[420, 680], [1000, 1300]],
  lanes: [{ id: 'chimney', name: 'The Chimney', half: 3, path: [[623, 0], [1001, 0]] }],
  cabins: [[500, 48, 0.3], [1250, -50, -0.3]],
  zones: [[420, 'Upper Hairpins'], [680, 'Ice Hairpins'], [1000, 'Storm Hairpins'], [1300, 'Black Ice'], [1700, 'Last Hairpins']],
}

export const crevasseGlacier = {
  id: 'crevasse-glacier',
  name: 'Crevasse Glacier',
  tier: 'hard',
  level: 9,
  rating: 5,
  medals: [48.6, 50.9, 55.9],
  rockProp: 'serac',
  tagline: 'A blue-ice glacier under the northern lights: a crevasse on every straight and a turn after every landing',
  tip: 'Tuck into a crevasse and you fly it. Too slow? Ride a snow bridge, if you can hold the line. Seracs guard the turns.',
  theme: 'aurora',
  seed: 281,
  length: 1800,
  half: [[0, 8], [80, 6], [1800, 6]],
  walls: 1.6,
  forest: 0.05,
  berms: 12,
  grade: [[0, 0.3], [600, 0.31], [1200, 0.3]],
  path: [[0, 0], ...jumpCells(60, 155, 110, [0, -15, 14, -14, 15, -14, 14, -15, 14, -10, 0]), [1800, 0]],
  ice: [[60, 1800]],
  jumps: [
    { d: 80, height: 1.2, gap: 18, depth: 10, pop: 3, crevasse: true, bridges: [[-3.8, 1.4]] },
    { d: 235, height: 1.2, gap: 20, depth: 12, pop: 2, crevasse: true },
    { d: 390, height: 1.2, gap: 20, depth: 12, pop: 2, crevasse: true, bridges: [[3.8, 1.2]] },
    { d: 545, height: 1.2, gap: 22, depth: 12, pop: 2, crevasse: true },
    { d: 700, height: 1.2, gap: 22, depth: 12, pop: 2, crevasse: true, bridges: [[0, 1.1]] },
    { d: 855, height: 1.2, gap: 24, depth: 12, pop: 2, crevasse: true },
    { d: 1010, height: 1.2, gap: 22, depth: 12, pop: 2, crevasse: true, bridges: [[-3.8, 1.1]] },
    { d: 1165, height: 1.2, gap: 24, depth: 12, pop: 2, crevasse: true },
    { d: 1320, height: 1.2, gap: 24, depth: 12, pop: 2, crevasse: true, bridges: [[3.8, 1]] },
    { d: 1475, height: 1.2, gap: 26, depth: 12, pop: 2, crevasse: true },
    { d: 1630, height: 1.2, gap: 26, depth: 12, pop: 2, crevasse: true },
  ],
  decor: [
    ['serac', 150, 18, { s: 2.6 }], ['serac', 420, -20, { s: 3 }], ['serac', 680, 20, { s: 2.4 }],
    ['serac', 940, -20, { s: 3.2 }], ['serac', 1200, 20, { s: 2.8 }], ['serac', 1460, -20, { s: 2.2 }],
  ],
  zones: [[200, 'Icefall'], [600, 'Bridges'], [1000, 'Blue Ice'], [1380, 'The Wide Ones'], [1800, 'The Last Crevasse']],
}

// Easiest first within each tier; Daily.mjs picks one per tier each day.
export const tracks = [corduroy, rollercoaster, larchWoods, kickerCanyon, frozenLake, bobsled, knifeEdge, hairpinWall, crevasseGlacier]
