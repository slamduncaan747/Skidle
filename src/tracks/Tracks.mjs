// The daily track pack. Every track is plain data for buildTrack (Track.mjs),
// so a level designer can write or tweak them directly. Distances (d) run
// downhill in metres; x and offsets are metres right of the lane centre.
//
// These are races, not slaloms: there are no gates. Anywhere inside the piste
// counts, so the course itself is the challenge. Walls scrub speed, trees cost
// a third of it, boulders stop you dead and a slow gap jump drops you in the pit.
//
// Ten tracks, level 1 (green) to level 10 (extreme), each built around its
// own idea. `rating` indexes the piste colours below.
//    1 Fox Run          big sweeping valley turns, rollers, a first shortcut
//    2 Larch Glade      tree skiing: pick gaps through the larches or take the cat track
//    3 Kicker Canyon    a jump line: rhythm kickers, a step down, gaps, Big Line or Chicken Run
//    4 Frozen Falls     a frozen creek: ice, frozen waterfalls to drop, a frozen lake, a secret cave
//    5 Moonlight Gully  a narrow bobsled gully with banked turns, ice and boulders
//    6 Avalanche Alley  a debris chute: boulder fields, rubble bumps, the Fence Line
//    7 Widowmaker       steep and narrow: cornice, hairpins, boulder field, cliff, crevasse
//    8 Crevasse Field   a glacier under the northern lights: jump the crevasses or ride snow bridges
//    9 Pillow Line      steep old forest: a stack of pillow drops, the Staircase, deep powder
//   10 Summit Line      everything, in a blizzard, from the summit to the valley
//
// Secret lanes (secret: true) get no signs or hints, just a cairn at the mouth.
// Every track has medal times; tests/tracks.test.mjs keeps them honest.

// Piste colours for levels 1 to 5.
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

export const foxRun = {
  id: 'fox-run',
  name: 'Fox Run',
  level: 1,
  rating: 0,
  medals: [44.6, 47.8, 52.8],
  tagline: 'A wide sunny valley of big sweeping turns, rollers and a kicker to finish',
  tip: 'Cut the inside of each turn without touching the wall. The Fox Hole skips the big bend.',
  theme: 'alpineDay',
  seed: 11,
  length: 1300,
  half: 16,
  forest: 0.45,
  berms: 8,
  grade: [[0, 0.2], [300, 0.22], [700, 0.21], [1000, 0.23]],
  path: [
    [0, 0], [70, 0], [170, 32], [240, 32], [340, -28], [420, -28], [520, 30], [600, 30],
    [700, -12], [780, -12], [880, 30], [960, 30], [1060, 0], [1300, 0],
  ],
  lanes: [{ id: 'fox', name: 'Fox Hole', half: 6, path: [[430, -24], [480, -18], [700, -12], [760, -12]] }],
  trees: [[290, 0], [292, 2.5], [640, 2], [905, -2], [908, 1], [560, 2, 'fox'], [610, -2.5, 'fox']],
  jumps: [
    { d: 500, lane: 'fox', height: 1.2, pop: 1.2 },
    { d: 750, offset: 9, width: 4, height: 1.4, pop: 1.4 },
    { d: 1230, height: 2.4, pop: 2.6 },
  ],
  rollers: [{ from: 1080, to: 1200, wave: 40, amp: 1 }],
  cabins: [[560, 62, 0.4], [210, -36, -0.3], [930, -30, 0.2]],
  zones: [[160, 'Fox Drop'], [440, 'Valley Sweepers'], [700, 'Fox Bend'], [1060, 'Meadow Turns'], [1210, 'Rollers'], [1300, 'Last Kicker']],
}

export const larch = {
  id: 'larch-glade',
  name: 'Larch Glade',
  level: 2,
  rating: 1,
  medals: [44.5, 47.4, 52.4],
  treeProp: 'larch',
  forestMix: ['larch', 0.55],
  tagline: 'Tree skiing through golden larches, or the long way round on the cat track',
  tip: 'Look for the gaps, not the trees. The Cat Track is clear but long; the Needle is short and tight.',
  theme: 'dusk',
  seed: 71,
  length: 1400,
  half: 14,
  forest: 0.85,
  grade: [[0, 0.24], [200, 0.26], [600, 0.24], [900, 0.27], [1200, 0.25]],
  path: [
    [0, 0], [60, 0], [140, 18], [220, -18], [300, 10], [360, 10], [460, -38], [540, -38],
    [640, 14], [720, 14], [800, -16], [880, -16], [960, 12], [1040, 12], [1120, -10], [1200, 0], [1400, 0],
  ],
  lanes: [
    { id: 'needle', name: 'The Needle', half: 5, path: [[370, 8], [420, 4], [660, 4], [710, 10]] },
    { id: 'cat', name: 'Cat Track', half: 5, path: [[810, -20], [860, -32], [1000, -30], [1060, 0], [1110, -6]] },
  ],
  trees: [
    ...scatterRows('main', 150, 330, { every: 22, span: 12, spacing: 9, seed: 3 }),
    ...scatterRows('main', 470, 600, { every: 20, span: 12, spacing: 8, seed: 5 }),
    ...scatterRows('needle', 450, 640, { every: 24, span: 3, spacing: 5.5, seed: 9 }),
    ...scatterRows('main', 830, 1080, { every: 17, span: 12, spacing: 7, seed: 7 }),
  ],
  jumps: [
    { d: 700, offset: -8, width: 4, height: 1.5, pop: 1.5 },
    { d: 1240, height: 2.6, pop: 2.8 },
  ],
  moguls: [[1140, 1200]],
  cabins: [[330, 50, 0.3], [345, 56, -0.4], [600, -60, 0.9]],
  zones: [[140, 'Trailhead'], [360, 'Open Larches'], [700, 'The Needle'], [800, 'Hip Jump'], [1100, 'Deep Glade'], [1210, 'Bumps'], [1400, 'Finish Kicker']],
}

export const kickerCanyon = {
  id: 'kicker-canyon',
  name: 'Kicker Canyon',
  level: 3,
  rating: 2,
  medals: [46.6, 49.6, 54.6],
  tagline: 'A jump line down a sunlit canyon: rhythm kickers, a step down and two gaps',
  tip: 'Land straight and tuck for the gaps. Big Line flies the canyon; Chicken Run takes the bumps.',
  theme: 'goldenHour',
  seed: 31,
  length: 1480,
  half: 9,
  forest: 0.4,
  grade: [[0, 0.27], [240, 0.25], [400, 0.28], [700, 0.26], [1100, 0.28]],
  path: [
    [0, 0], [210, 0], [300, 28], [360, 28], [450, -8], [500, 8], [550, -8], [600, 0], [740, 0],
    [800, 18], [860, 34], [940, 34], [1000, 10], [1040, 0], [1120, 0], [1180, -22], [1240, -22], [1300, 0], [1480, 0],
  ],
  lanes: [{ id: 'big', name: 'Big Line', half: 5, path: [[745, -2], [790, -6], [990, -6], [1035, -2]] }],
  rocks: [
    [405, -6.5], [408, 6.5], [470, 4], [525, -4], [575, 4],
    [880, -5, 'main', 1.2], [920, 4, 'main', 1.2], [1200, -4], [1225, 3],
  ],
  jumps: [
    { d: 40, height: 1.4, pop: 1.5 },
    { d: 100, height: 1.6, pop: 1.6 },
    { d: 160, height: 1.8, pop: 1.8 },
    { d: 380, kind: 'drop', height: 4, run: 30 },
    { d: 650, height: 1.8, gap: 20, depth: 8, pop: 3.2 },
    { d: 820, lane: 'big', height: 2, gap: 30, depth: 10, pop: 3.8 },
    { d: 1150, offset: 7, width: 4, height: 1.5, pop: 1.5 },
    { d: 1400, height: 3, pop: 3.2 },
  ],
  moguls: [[830, 960]],
  rollers: [{ from: 1310, to: 1390, wave: 36, amp: 1.1 }],
  cabins: [[330, 50, 0.6], [900, -40, -0.5]],
  zones: [[210, 'Rhythm Line'], [420, 'Step Down'], [620, 'Canyon Esses'], [740, 'First Gap'], [1040, 'Big Line or Chicken Run'], [1300, 'Hip'], [1480, 'Canyon Kicker']],
}

export const moonlight = {
  id: 'moonlight-gully',
  name: 'Moonlight Gully',
  level: 5,
  rating: 3,
  medals: [43.6, 46.9, 51.9],
  tagline: 'A narrow bobsled gully at night: banked turns, black ice and boulders on the inside',
  tip: 'Use the banks and stay off the walls. Boulders guard the apexes. The Ice Cave is a straight, slick shortcut.',
  theme: 'night',
  seed: 47,
  length: 1520,
  half: [[0, 9], [80, 9], [120, 6], [1400, 6], [1440, 8]],
  forest: 0.7,
  berms: 14,
  grade: [[0, 0.26], [150, 0.29], [560, 0.26], [900, 0.3], [1250, 0.27]],
  path: [
    [0, 0], [100, 0], [150, 12], [200, -12], [250, 12], [300, -12], [350, 10], [400, 0],
    [460, 24], [520, 24], [580, -2], [630, 14], [680, -10], [740, 14], [800, 0], [860, 0],
    [920, 16], [970, -14], [1020, 16], [1070, -14], [1120, 16], [1170, -10], [1220, 0], [1300, 0], [1520, 0],
  ],
  ice: [[150, 350], [900, 1120]],
  lanes: [
    { id: 'cave', name: 'Ice Cave', half: 4, ice: [[580, 760]], path: [[535, 22], [580, 10], [760, 4], [810, 0]] },
  ],
  rocks: [
    [175, 5], [225, -5], [275, 5], [325, -5],
    [490, -4], [655, 4], [710, -3],
    [945, 5], [995, -5], [1045, 5], [1095, -5], [1145, 4],
    [1260, -3.5], [1270, 3.5],
  ],
  jumps: [
    { d: 420, height: 1.6, pop: 1.8 },
    { d: 860, height: 1.8, gap: 20, depth: 8, pop: 3.4 },
    { d: 1420, height: 4, run: 22, pop: 3.2 },
  ],
  tunnels: [[600, 740, 'cave']],
  zones: [[140, 'Moon Bowl'], [400, 'Bobsled'], [580, 'Gully Kicker'], [800, 'Ice Cave'], [890, 'Night Gap'], [1220, 'Black Ice'], [1520, 'Moon Jump']],
}

export const widowmaker = {
  id: 'widowmaker',
  name: 'Widowmaker',
  level: 7,
  rating: 4,
  medals: [45.7, 50, 55],
  tagline: 'Steep, narrow and blind: cornice, hairpins, a boulder field, a cliff and the crevasse',
  tip: 'Finishing without a crash is the achievement. The Goat Path and Widow Gap are for the brave.',
  theme: 'storm',
  seed: 23,
  length: 1650,
  half: [[0, 9], [500, 8], [560, 9], [720, 9], [760, 6], [1100, 6], [1140, 5], [1650, 5]],
  forest: 0.6,
  berms: 10,
  grade: [[0, 0.33], [120, 0.3], [520, 0.33], [720, 0.28], [1000, 0.32], [1150, 0.29], [1450, 0.27]],
  path: [
    [0, 0], [80, 0], [150, -36], [225, -4], [300, -36], [375, -4], [450, -34], [520, 0], [720, 0],
    [800, -46], [880, -46], [960, 0], [1000, 0], [1120, 0],
    [1160, 9], [1200, -9], [1240, 9], [1280, -9], [1320, 9], [1360, -8], [1400, 0], [1650, 0],
  ],
  ice: [[520, 720], [1140, 1400]],
  lanes: [
    { id: 'goat', name: 'Goat Path', half: 3.5, ice: [[200, 320]], path: [[85, 4], [135, 12], [470, 12], [515, 3]] },
    { id: 'gap', name: 'Widow Gap', half: 4.5, path: [[725, -3], [760, -6], [915, -6], [960, -2]] },
  ],
  trees: [
    [768, -4.2], [768, 4.2], [802, 0.5],
  ],
  rocks: [
    ...scatterRows('main', 540, 705, { every: 11, span: 8, spacing: 5.6, seed: 13, r: 1.2 }),
    [1185, 4], [1225, -4], [1265, 4], [1305, -4], [1345, 3.5],
    [190, 1.8, 'goat', 0.9], [260, -1.8, 'goat', 0.9], [340, 1.8, 'goat', 0.9], [410, -1.8, 'goat', 0.9],
  ],
  jumps: [
    { d: 45, kind: 'drop', height: 4, run: 30 },
    { d: 785, lane: 'gap', height: 2, gap: 30, depth: 10, pop: 3.8 },
    { d: 1050, kind: 'drop', height: 4.5, gap: 16, depth: 5, pop: 1.6 },
    { d: 1560, height: 1.6, gap: 20, depth: 10, pop: 3.2 },
  ],
  moguls: [[1420, 1500]],
  cabins: [[600, -40, 0.6], [1190, 34, -0.5]],
  zones: [[100, 'Cornice'], [520, 'Hairpins'], [720, 'Boulder Field'], [970, 'Widow Bend'], [1140, 'The Step'], [1410, 'Knife Esses'], [1510, 'Bumps'], [1650, 'Crevasse']],
}

export const frozenFalls = {
  id: 'frozen-falls',
  name: 'Frozen Falls',
  level: 4,
  rating: 2,
  medals: [41.8, 44.7, 49.7],
  tagline: 'Down a frozen creek at sunrise: ice, two frozen waterfalls, a frozen lake and a cave behind the falls',
  tip: 'Edges bite less on ice, so start each turn early. The Creek Cut skips the big bend. Something hides behind the second waterfall.',
  theme: 'sunrise',
  seed: 53,
  length: 1450,
  half: [[0, 10], [640, 10], [690, 19], [830, 19], [880, 10], [1450, 10]],
  forest: 0.6,
  berms: 9,
  grade: [[0, 0.25], [340, 0.28], [640, 0.22], [880, 0.29], [1250, 0.26]],
  path: [
    [0, 0], [80, 0], [150, 16], [220, -14], [290, 10], [340, 0], [420, 0], [500, 34], [560, 34], [640, 0],
    [960, 0], [1030, -32], [1100, -32], [1170, 6], [1240, -10], [1300, 0], [1450, 0],
  ],
  ice: [[360, 500], [560, 640], [660, 860], [930, 1240]],
  lanes: [
    { id: 'cut', name: 'Creek Cut', half: 4.5, ice: [[470, 600]], path: [[425, -2], [470, -6], [600, -6], [645, -2]] },
    { id: 'behind', name: 'Behind the Falls', half: 4, secret: true, ice: [[990, 1150]], path: [[965, 3], [1000, 8], [1140, 8], [1175, 5]] },
  ],
  rocks: [
    ...scatterRows('main', 700, 830, { every: 20, span: 15, spacing: 9, seed: 21, r: 1.1 }),
    [520, 1.8, 'cut', 0.9], [575, -1.8, 'cut', 0.9],
    [1200, -3.5], [1265, 3],
  ],
  jumps: [
    { d: 360, kind: 'drop', height: 3.5, run: 24 },
    { d: 900, kind: 'drop', height: 4, run: 26 },
    { d: 1380, height: 2.8, pop: 3 },
  ],
  tunnels: [[1008, 1132, 'behind']],
  decor: [
    ['iceFall', 368, -18, { width: 7, tall: 7 }], ['iceFall', 370, 17, { width: 5, tall: 6 }],
    ['iceFall', 908, -17, { width: 8, tall: 8 }], ['iceFall', 906, 17, { width: 6, tall: 7 }],
    ['iceFall', 1010, 17, { width: 4, tall: 7 }],
  ],
  cabins: [[260, 40, 0.4], [760, -48, -0.2]],
  zones: [[340, 'Creek Esses'], [420, 'First Falls'], [640, 'Creek Cut'], [880, 'Frozen Lake'], [960, 'Second Falls'], [1300, 'Ice Bends'], [1450, 'Sunrise Kicker']],
}

export const avalancheAlley = {
  id: 'avalanche-alley',
  name: 'Avalanche Alley',
  level: 6,
  rating: 3,
  medals: [46.4, 49.5, 54.5],
  tagline: 'An old avalanche path on a bluebird day: boulder fields, rubble bumps and the Fence Line',
  tip: 'Boulders stop you dead, so look two rows ahead. The Fence Line is fast and tight. There is a way through the trees, if you can find it.',
  theme: 'bluebird',
  seed: 61,
  length: 1550,
  half: [[0, 10], [100, 9], [420, 9], [560, 9], [600, 8], [1550, 8]],
  forest: 0.55,
  berms: 10,
  grade: [[0, 0.3], [400, 0.27], [560, 0.31], [900, 0.28], [1220, 0.3]],
  path: [
    [0, 0], [90, 0], [170, -24], [250, 18], [330, -20], [400, 0], [560, 0], [620, 30], [690, 30], [760, -10], [820, -10],
    [900, 24], [960, 24], [1040, -6], [1100, 10], [1160, -6], [1220, 0], [1550, 0],
  ],
  lanes: [
    { id: 'fence', name: 'Fence Line', half: 3.5, path: [[575, 2], [610, -4], [740, -6], [790, -8]] },
    { id: 'trees', name: 'Tree Island', half: 4.5, secret: true, path: [[830, -8], [870, -2], [1000, -2], [1045, -4]] },
  ],
  trees: scatterRows('trees', 885, 990, { every: 18, span: 2.5, spacing: 5.5, seed: 31 }),
  rocks: [
    ...scatterRows('main', 425, 545, { every: 14, span: 7, spacing: 6, seed: 17, r: 1.2 }),
    ...scatterRows('main', 1240, 1350, { every: 14, span: 6.5, spacing: 7.5, seed: 25, r: 1.2 }),
    [650, 1.5, 'fence', 0.9], [700, -1.5, 'fence', 0.9],
  ],
  moguls: [[565, 640, 'main', 1.1]],
  jumps: [
    { d: 1100, offset: -5, width: 3.5, height: 1.5, pop: 1.5 },
    { d: 1400, height: 1.8, gap: 22, depth: 9, pop: 3.4 },
  ],
  decor: [
    ['avalancheFence', 120, -30, { length: 12, ry: 0.15 }], ['avalancheFence', 190, 36, { length: 12, ry: -0.1 }],
    ['avalancheFence', 300, -38, { length: 14, ry: 0.1 }], ['avalancheFence', 470, 26, { length: 12 }],
    ['avalancheFence', 520, -24, { length: 10, ry: -0.1 }], ['avalancheFence', 660, 2, { length: 6 }],
    ['avalancheFence', 860, 50, { length: 12 }], ['avalancheFence', 1180, 26, { length: 14, ry: 0.2 }],
    ['avalancheFence', 1300, -24, { length: 12 }],
  ],
  cabins: [[340, 46, 0.3]],
  zones: [[400, 'Fence Turns'], [560, 'Debris Field'], [820, 'Rubble Bumps'], [1060, 'Tree Island'], [1220, 'Hip'], [1380, 'Lower Debris'], [1550, 'Runout Gap']],
}

export const crevasseField = {
  id: 'crevasse-field',
  name: 'Crevasse Field',
  level: 8,
  rating: 4,
  medals: [42.9, 45.8, 50.8],
  tagline: 'A glacier at night under the northern lights: jump the crevasses or thread the snow bridges',
  tip: 'Tuck into a crevasse and you fly it. Too slow? Ride a snow bridge, if you can hold the line. Seracs guard the maze.',
  theme: 'aurora',
  seed: 83,
  length: 1600,
  half: [[0, 9], [120, 7], [420, 7], [440, 9], [520, 9], [560, 6.5], [1600, 6]],
  forest: 0.15,
  berms: 10,
  rockProp: 'serac',
  grade: [[0, 0.3], [180, 0.32], [440, 0.27], [560, 0.31], [900, 0.3], [1300, 0.28]],
  path: [
    [0, 0], [100, 0], [180, -20], [260, 16], [340, -16], [420, 0], [520, 0], [600, 28], [680, 28], [760, 0], [860, 0],
    [940, -30], [1020, -30], [1100, 0], [1160, 12], [1220, -12], [1280, 0], [1600, 0],
  ],
  ice: [[180, 420], [560, 800], [1100, 1300]],
  lanes: [
    { id: 'moulin', name: 'The Moulin', half: 3.5, secret: true, ice: [[530, 770]], path: [[530, -3], [570, -6], [720, -6], [765, -2]] },
    { id: 'seracs', name: 'Serac Maze', half: 4.5, path: [[868, -1], [910, -8], [1060, -8], [1105, -1]] },
  ],
  rocks: [
    ...scatterRows('seracs', 925, 1045, { every: 16, span: 3.5, spacing: 6, seed: 44, r: 1.2 }),
    ...scatterRows('main', 590, 740, { every: 16, span: 4, spacing: 8.5, seed: 43, r: 1.1 }),
    [1170, 3.5], [1205, -3.5], [1235, 4.2], [1265, -3],
  ],
  jumps: [
    { d: 460, height: 1.2, gap: 18, depth: 10, pop: 3, crevasse: true, bridges: [[-5, 1.6], [4.5, 1.6]] },
    { d: 800, height: 1.4, gap: 22, depth: 10, pop: 3.3, crevasse: true, bridges: [[0, 1.4]] },
    { d: 1340, height: 1.6, gap: 26, depth: 12, pop: 3.8, crevasse: true },
  ],
  tunnels: [[585, 705, 'moulin']],
  decor: [
    ['serac', 140, -24, { s: 2.6 }], ['serac', 300, 30, { s: 3 }], ['serac', 560, -30, { s: 2.4 }],
    ['serac', 990, 22, { s: 3.2 }], ['serac', 1450, -22, { s: 2.8 }], ['serac', 1520, 20, { s: 2.2 }],
  ],
  zones: [[420, 'Icefall'], [520, 'First Crevasse'], [760, 'The Moulin'], [860, 'Bridge'], [1100, 'Serac Maze'], [1300, 'Blue Ice'], [1600, 'The Big One']],
}

export const pillowLine = {
  id: 'pillow-line',
  name: 'Pillow Line',
  level: 9,
  rating: 4,
  medals: [46, 52.2, 57.2],
  tagline: 'Steep old forest in the last sun: tight trees, a stack of pillow drops, a cliff gap and deep powder',
  tip: 'Land each pillow straight before the next. The Staircase drops three in a row. Powder in the lower trees bogs you down, so keep it moving.',
  theme: 'goldenHour',
  seed: 97,
  length: 1600,
  half: [[0, 9], [120, 8], [340, 8], [380, 9], [540, 9], [580, 7], [1600, 6]],
  forest: 0.85,
  berms: 10,
  grade: [[0, 0.33], [340, 0.3], [560, 0.33], [960, 0.31], [1380, 0.29]],
  path: [
    [0, 0], [100, 0], [165, -13], [230, 10], [290, -11], [340, 0], [540, 0], [620, 34], [700, 34], [780, -4], [840, 10],
    [900, -8], [960, 0], [1060, 0], [1120, -22], [1180, 14], [1240, -20], [1300, 10], [1360, 0], [1600, 0],
  ],
  powder: [[1070, 1350]],
  lanes: [
    { id: 'stairs', name: 'The Staircase', half: 4.5, path: [[548, 0], [585, -5], [750, -5], [790, -2]] },
    { id: 'spine', name: 'The Spine', half: 3, secret: true, path: [[1062, 0], [1100, 2], [1320, 2], [1365, 1]] },
  ],
  trees: [
    ...scatterRows('main', 135, 320, { every: 18, span: 6.5, spacing: 7.5, seed: 59 }),
    ...scatterRows('main', 840, 950, { every: 17, span: 6, spacing: 7.5, seed: 54 }),
  ],
  rocks: [[1150, 1.5, 'spine', 0.8], [1210, -1.4, 'spine', 0.8], [1275, 1.4, 'spine', 0.8]],
  jumps: [
    { d: 380, kind: 'drop', height: 2.6, run: 14 },
    { d: 435, kind: 'drop', height: 2.6, run: 14 },
    { d: 490, kind: 'drop', height: 2.8, run: 14 },
    { d: 605, lane: 'stairs', kind: 'drop', height: 2.6, run: 12 },
    { d: 660, lane: 'stairs', kind: 'drop', height: 2.8, run: 12 },
    { d: 715, lane: 'stairs', kind: 'drop', height: 3, run: 12 },
    { d: 1000, kind: 'drop', height: 4.5, gap: 15, depth: 5, pop: 1.6 },
    { d: 1540, height: 3, pop: 3.2 },
  ],
  moguls: [[1400, 1480]],
  cabins: [[560, 40, 0.5], [1450, -34, 0.2]],
  zones: [[340, 'Old Growth'], [540, 'Pillow Stack'], [800, 'The Staircase'], [960, 'Tree Slot'], [1060, 'Cliff Gap'], [1360, 'Deep Trees'], [1490, 'Bumps'], [1600, 'Last Pillow']],
}

export const summitLine = {
  id: 'summit-line',
  name: 'Summit Line',
  level: 10,
  rating: 5,
  medals: [49.9, 52.8, 57.8],
  tagline: 'From the summit to the valley in a blizzard: cornice, knife ridge, couloir, pillows, a crevasse, boulders and the final gap',
  tip: 'You can see about two turns ahead. Trust the poles. Finishing at all is an achievement; finishing clean is legend.',
  theme: 'blizzard',
  seed: 101,
  length: 1800,
  half: [[0, 8], [90, 7], [110, 4.5], [320, 4.5], [360, 5.5], [640, 5.5], [680, 7], [1040, 7], [1080, 6], [1800, 5]],
  forest: 0.6,
  berms: 12,
  grade: [[0, 0.36], [110, 0.31], [340, 0.35], [650, 0.33], [800, 0.31], [1100, 0.34], [1460, 0.3]],
  path: [
    [0, 0], [100, 0], [160, 5], [220, -5], [280, 4], [330, 0], [380, 14], [430, -14], [480, 14], [530, -14], [580, 10],
    [630, 0], [800, 0], [880, -32], [960, -32], [1040, 0], [1140, 0], [1200, 18], [1260, -18], [1320, 18], [1380, -16],
    [1440, 0], [1800, 0],
  ],
  ice: [[110, 330], [360, 640], [1140, 1440]],
  lanes: [
    { id: 'couloir', name: 'Hidden Couloir', half: 3.2, secret: true, ice: [[360, 610]], path: [[345, 1], [380, 2], [600, 2], [635, 1]] },
    { id: 'garden', name: 'Rock Garden', half: 4.5, path: [[815, -2], [850, -6], [1000, -6], [1035, -2]] },
  ],
  trees: [[1190, 3], [1250, -3], [1310, 3], [1370, -3]],
  rocks: [
    ...scatterRows('garden', 865, 985, { every: 14, span: 2.2, spacing: 7, seed: 61, r: 1 }),
    ...scatterRows('main', 1460, 1540, { every: 14, span: 3.5, spacing: 6.5, seed: 67, r: 1.1 }),
    [420, 1.6, 'couloir', 0.7], [500, -1.6, 'couloir', 0.7], [570, 1.6, 'couloir', 0.7],
  ],
  jumps: [
    { d: 50, kind: 'drop', height: 5, run: 32 },
    { d: 680, kind: 'drop', height: 2.8, run: 14 },
    { d: 735, kind: 'drop', height: 3, run: 14 },
    { d: 1080, height: 1.4, gap: 20, depth: 12, pop: 3.5, crevasse: true, bridges: [[3.5, 1.3]] },
    { d: 1680, height: 1.6, gap: 26, depth: 12, pop: 3.6 },
  ],
  moguls: [[1550, 1610]],
  decor: [['cairn', 140, 7], ['cairn', 260, -7], ['serac', 1110, 14, { s: 2.4 }], ['serac', 1105, -14, { s: 2.8 }]],
  cabins: [[760, 36, 0.4]],
  zones: [[110, 'Summit Cornice'], [340, 'Knife Ridge'], [640, 'Couloir'], [800, 'Pillows'], [1040, 'Rock Garden'], [1140, 'Crevasse'], [1450, 'Storm Trees'], [1640, 'Boulders and Bumps'], [1800, 'Valley Gap']],
}

// Ordered easiest to hardest (level 1 to 10). Daily.mjs features one per day.
export const tracks = [foxRun, larch, kickerCanyon, frozenFalls, moonlight, avalancheAlley, widowmaker, crevasseField, pillowLine, summitLine]
