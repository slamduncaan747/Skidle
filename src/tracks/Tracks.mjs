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

// The Expert suite: levels 11 to 15. Each breaks the pattern of the first ten
// (a winding lane with a shortcut or two) with its own idea, and every one is
// harder than Summit Line. Running wide is no longer stopped by a wall: you
// skid out into the rough and crawl, so every mistake costs real time.
//   11 Knife Edge       exposed ridges: go over the edge and it costs 2 s
//   12 Hairpin Wall     switchbacks too sharp to carve at speed; brake, or cut the Chimney
//   13 The Braids       a delta of six chutes, each with its own hazard; no safe line
//   14 The Gauntlet     a night gully packed with boulders: pinball, rockfall, the shooting gallery
//   15 The Long Traverse  momentum: steep pitches, flats and rises, then a ladder of gaps
export const knifeEdge = {
  id: 'knife-edge',
  name: 'Knife Edge',
  suite: 'expert',
  level: 11,
  rating: 5,
  medals: [47.5, 51.7, 56.7],
  tagline: 'A bluebird ridge with nothing either side: knife edges, the Notch, a cat walk and the Spine',
  tip: 'Past the red poles the mountain falls away and costs you two seconds. The East Arete is shorter, icier and narrower still.',
  theme: 'bluebird',
  seed: 111,
  length: 1720,
  half: [[0, 10], [100, 10], [135, 4], [600, 4], [650, 7.5], [770, 7.5], [800, 3.6], [1110, 3.6], [1150, 8], [1350, 8], [1390, 3.6], [1720, 3.6]],
  forest: 0.35,
  berms: 6,
  grade: [[0, 0.34], [140, 0.3], [600, 0.35], [800, 0.17], [1110, 0.36], [1390, 0.31]],
  path: [
    [0, 0], [110, 0], [180, 6], [250, -6], [320, 8], [400, -8], [470, 6], [540, -4], [600, 0], [800, 0],
    [870, -32], [1030, -32], [1100, 0], [1180, 10], [1260, -10], [1340, 6], [1400, 0], [1470, 5], [1540, -5], [1600, 0], [1720, 0],
  ],
  exposed: [[140, 600], [800, 1105], [1395, 1720]],
  ice: [[400, 560]],
  lanes: [
    { id: 'arete', name: 'East Arete', half: 3, ice: [[840, 1080]], exposed: [[800, 1110]], path: [[795, 0], [830, 1], [1070, 1], [1108, 0]] },
  ],
  rocks: [
    ...scatterRows('main', 690, 760, { every: 14, span: 5, spacing: 7.6, seed: 7, r: 1.1 }),
    ...scatterRows('main', 1170, 1340, { every: 13, span: 6, spacing: 7.6, seed: 2, r: 1.1 }),
    [920, 1.4, 'main', 0.8], [990, -1.4, 'main', 0.8],
    [900, 1.7, 'arete', 0.7], [1000, -1.7, 'arete', 0.7],
  ],
  jumps: [
    { d: 60, kind: 'drop', height: 4, run: 30 },
    { d: 615, height: 1.8, gap: 24, depth: 12, pop: 3.4 },
    { d: 1640, height: 1.6, gap: 22, depth: 12, pop: 3.4 },
  ],
  rollers: [{ from: 1420, to: 1600, wave: 44, amp: 1.2 }],
  decor: [['cairn', 120, 8], ['cairn', 790, 6]],
  zones: [[135, 'Summit'], [600, 'Knife Edge'], [650, 'The Notch'], [790, 'Saddle'], [1110, 'Cat Walk or East Arete'], [1390, 'Boulder Bowl'], [1630, 'The Spine'], [1720, 'Last Notch']],
}

export const hairpinWall = {
  id: 'hairpin-wall',
  name: 'Hairpin Wall',
  suite: 'expert',
  level: 12,
  rating: 5,
  medals: [52.5, 59.8, 64.8],
  tagline: 'Switchbacks down a storm-lashed face, too tight to carve at full speed',
  tip: 'Brake before each hairpin or you skid into the rough. The Chimney cuts straight through the switchbacks, if you can ride its bumps and rocks.',
  theme: 'storm',
  seed: 121,
  length: 1760,
  half: [[0, 9], [80, 7.5], [1500, 7.5], [1540, 5], [1760, 5]],
  forest: 0.6,
  berms: 14,
  grade: [[0, 0.36], [120, 0.4], [480, 0.37], [520, 0.41], [900, 0.36], [1000, 0.4], [1500, 0.34]],
  path: [
    [0, 0], [80, 0], [130, 24], [185, -22], [240, 24], [295, -22], [350, 22], [410, 0], [470, 0],
    [525, -26], [585, 26], [645, -26], [705, 26], [760, 0], [880, 0],
    [930, 22], [975, -20], [1020, 22], [1065, -20], [1110, 22], [1155, -20], [1200, 0], [1280, 0],
    [1330, -24], [1390, 24], [1450, -20], [1500, 0], [1760, 0],
  ],
  ice: [[500, 760], [1290, 1500]],
  lanes: [
    {
      id: 'chimney', name: 'The Chimney', half: 2.8, powder: [[480, 740]],
      path: [[415, 0], [450, 0], [730, 0], [765, 0]],
    },
  ],
  rocks: [
    [130, 7, 'main', 1.2], [185, -6, 'main', 1.2], [240, 7, 'main', 1.2], [295, -6, 'main', 1.2],
    [930, 6, 'main', 1.2], [975, -6, 'main', 1.2], [1020, 6, 'main', 1.2], [1065, -6, 'main', 1.2], [1110, 6, 'main', 1.2], [1155, -6, 'main', 1.2],
  ],
  moguls: [[470, 740, 'chimney', 1]],
  jumps: [
    { d: 795, height: 1.8, gap: 22, depth: 10, pop: 3.4 },
    { d: 1640, height: 1.6, gap: 24, depth: 10, pop: 3.6 },
  ],
  cabins: [[440, 44, 0.3], [1230, -42, -0.3]],
  zones: [[410, 'Upper Hairpins'], [770, 'Ice Corkscrew'], [880, 'The Bench'], [1200, 'Storm Hairpins'], [1500, 'Black Ice Hairpins'], [1760, 'The Funnel']],
}

export const theBraids = {
  id: 'the-braids',
  name: 'The Braids',
  suite: 'expert',
  level: 13,
  rating: 5,
  medals: [49.1, 52.3, 57.3],
  tagline: 'A delta of chutes in the golden hour: every braid has its own hazard and none of them is safe',
  tip: 'Choose early. Glass Chute is ice, Fly Line is two gaps, the Slot is a rock corridor, and something hides beyond the Slot.',
  theme: 'goldenHour',
  seed: 131,
  length: 1800,
  half: [[0, 9], [100, 6], [1700, 6], [1800, 6]],
  forest: 0.75,
  treeProp: 'larch',
  forestMix: ['larch', 0.4],
  berms: 8,
  grade: [[0, 0.32], [600, 0.3], [1150, 0.34], [1620, 0.3]],
  path: [
    [0, 0], [100, 0], [600, 0], [640, 0], [1100, 0], [1180, 0], [1620, 0], [1800, 0],
  ],
  lanes: [
    { id: 'glass', name: 'Glass Chute', half: 3.6, ice: [[160, 560]], path: [[150, -2.4], [200, -24], [300, -30], [400, -20], [500, -30], [552, -2.4]] },
    { id: 'fly', name: 'Fly Line', half: 4, path: [[155, 2], [205, 26], [505, 26], [553, 2]] },
    { id: 'slot', name: 'The Slot', half: 3, path: [[648, -3.2], [690, -24], [1050, -24], [1095, -3.2]] },
    { id: 'keyhole', name: 'The Keyhole', half: 3, secret: true, ice: [[790, 1000]], exposed: [[790, 1000]], path: [[730, -24], [770, -44], [1000, -44], [1040, -24]] },
    { id: 'bridge', name: 'Snow Bridge', half: 4, path: [[1185, 2], [1225, 24], [1580, 24], [1618, 2]] },
    { id: 'cave', name: 'Blue Cave', half: 3.4, ice: [[1230, 1570]], path: [[1188, -2.6], [1228, -24], [1575, -24], [1616, -2.6]] },
  ],
  trees: [
    ...scatterRows('main', 170, 540, { every: 12, span: 4.5, spacing: 7.4, seed: 13 }),
    ...scatterRows('main', 1640, 1700, { every: 14, span: 4.5, spacing: 7.6, seed: 2 }),
  ],
  rocks: [
    [240, 1.6, 'glass', 0.8], [330, -1.6, 'glass', 0.8], [440, 1.6, 'glass', 0.8],
    [720, 1.6, 'slot', 0.6], [790, -1.6, 'slot', 0.6], [860, 1.6, 'slot', 0.6], [930, -1.6, 'slot', 0.6], [1000, 1.6, 'slot', 0.6],
    [1300, 1.6, 'cave', 0.8], [1380, -1.6, 'cave', 0.8], [1460, 1.6, 'cave', 0.8],
  ],
  jumps: [
    { d: 250, lane: 'fly', height: 1.8, gap: 22, depth: 10, pop: 3.4 },
    { d: 380, lane: 'fly', height: 1.8, gap: 24, depth: 10, pop: 3.6 },
    { d: 880, lane: 'keyhole', kind: 'drop', height: 4.5, run: 26 },
    { d: 1330, height: 1.4, gap: 26, depth: 12, pop: 3.6, crevasse: true },
    { d: 1340, lane: 'bridge', height: 1.4, gap: 24, depth: 12, pop: 3.4, crevasse: true, bridges: [[0, 1.2]] },
    { d: 1740, height: 2.8, pop: 3 },
  ],
  moguls: [[690, 1060, 'main', 0.9]],
  tunnels: [[1250, 1550, 'cave']],
  cabins: [[620, 46, 0.4], [1130, -44, -0.2]],
  zones: [[150, 'The Fan'], [560, 'Upper Braids'], [640, 'Confluence'], [1100, 'Middle Braids'], [1180, 'Confluence'], [1620, 'Lower Braids'], [1800, 'Delta']],
}

export const gauntlet = {
  id: 'the-gauntlet',
  name: 'The Gauntlet',
  suite: 'expert',
  level: 14,
  rating: 5,
  medals: [46.6, 49.1, 54.1],
  tagline: 'A night gully packed with boulders: pinball esses, rockfall, a powder trap and the shooting gallery',
  tip: 'Boulders stop you dead. Read two rows ahead and never tuck blind. The Mine Shaft runs under the rockfall, if you can find it.',
  theme: 'night',
  seed: 141,
  length: 1700,
  half: [[0, 8], [120, 6], [450, 6], [480, 6.5], [760, 6.5], [800, 7], [960, 7], [1000, 5], [1280, 5], [1320, 6], [1700, 5]],
  forest: 0.65,
  berms: 12,
  grade: [[0, 0.34], [150, 0.37], [460, 0.35], [780, 0.3], [960, 0.39], [1280, 0.34]],
  path: [
    [0, 0], [130, 0], [175, 10], [220, -10], [265, 10], [310, -10], [355, 10], [400, -8], [450, 0], [1450, 0], [1490, -9], [1530, 9], [1565, 0], [1700, 0],
  ],
  ice: [[960, 1280]],
  powder: [[790, 960]],
  lanes: [
    { id: 'mine', name: 'Mine Shaft', half: 3.4, secret: true, ice: [[500, 740]], path: [[455, 2.6], [495, 22], [740, 22], [775, 2.6]] },
  ],
  trees: scatterRows('main', 800, 950, { every: 14, span: 5.5, spacing: 8, seed: 23 }),
  rocks: [
    [175, 4, 'main', 1.2], [198, -2, 'main', 1.1], [220, -4, 'main', 1.2], [243, 2, 'main', 1.1], [265, 4, 'main', 1.2],
    [288, -2, 'main', 1.1], [310, -4, 'main', 1.2], [333, 2, 'main', 1.1], [355, 4, 'main', 1.2], [400, -3.5, 'main', 1.2],
    ...scatterRows('main', 480, 760, { every: 13, span: 5, spacing: 8, seed: 30, r: 1.15 }),
    [1000, 2.2], [1022, -2.2], [1044, 2.4], [1066, -2.2], [1088, 2.2], [1110, -2.4], [1132, 2.2], [1154, -2.2], [1176, 2.4], [1198, -2.2], [1220, 2.2], [1242, -2.4],
    ...scatterRows('main', 1300, 1440, { every: 12, span: 4.5, spacing: 7.6, seed: 3, r: 1.1 }),
    [560, 1.5, 'mine', 0.8], [640, -1.5, 'mine', 0.8],
  ],
  jumps: [
    { d: 60, kind: 'drop', height: 3.5, run: 26 },
    { d: 1600, height: 1.6, gap: 24, depth: 12, pop: 3.6 },
  ],
  tunnels: [[520, 720, 'mine']],
  cabins: [[470, -40, 0.4]],
  zones: [[130, 'Drop In'], [450, 'Pinball'], [780, 'Rockfall'], [960, 'Powder Trap'], [1290, 'Shooting Gallery'], [1450, 'Lower Rockfall'], [1580, 'Last Esses'], [1700, 'Gully Gap']],
}

export const longTraverse = {
  id: 'long-traverse',
  name: 'The Long Traverse',
  suite: 'expert',
  level: 15,
  rating: 5,
  medals: [56.9, 60, 65],
  tagline: 'Across a glacier at dusk: steep pitches, flats and rises that eat your speed, then a ladder of five crevasses',
  tip: 'Speed is everything here. Tuck the pitches, stay off the rough on the flats, and land every rung straight for the next.',
  theme: 'dusk',
  seed: 151,
  length: 1990,
  half: [[0, 8], [100, 6], [1400, 6], [1440, 5.5], [1990, 5.5]],
  forest: 0.2,
  rockProp: 'serac',
  berms: 10,
  grade: [
    [0, 0.4], [160, 0.06], [260, -0.04], [320, 0.42], [470, 0.05], [560, -0.05], [610, 0.42],
    [760, 0.06], [880, 0.44], [1040, 0.04], [1120, -0.04], [1170, 0.42], [1440, 0.26],
  ],
  path: [
    [0, 0], [100, 0], [150, 8], [200, -6], [260, 4], [320, 0], [380, -14], [440, 12], [500, -10], [560, 0],
    [620, 0], [680, 16], [740, -16], [800, 10], [880, 0], [940, -12], [1000, 12], [1060, -12], [1120, 0], [1990, 0],
  ],
  ice: [[320, 470], [880, 1040], [1440, 1990]],
  exposed: [[1440, 1935]],
  lanes: [
    { id: 'rib', name: 'Serac Rib', half: 3.2, ice: [[660, 860]], path: [[625, 2.4], [660, 24], [860, 24], [890, 2.4]] },
  ],
  rocks: [
    [700, 1.4, 'rib', 0.8], [780, -1.4, 'rib', 0.8],
    ...scatterRows('main', 1180, 1400, { every: 15, span: 4, spacing: 8, seed: 6, r: 1.1 }),
  ],
  jumps: [
    { d: 300, height: 1.4, gap: 18, depth: 10, pop: 3, crevasse: true, bridges: [[-3, 1.3]] },
    { d: 1460, height: 1.2, gap: 20, depth: 12, pop: 1.6, crevasse: true },
    { d: 1560, height: 1.2, gap: 22, depth: 12, pop: 1.6, crevasse: true },
    { d: 1660, height: 1.2, gap: 24, depth: 12, pop: 1.8, crevasse: true },
    { d: 1760, height: 1.2, gap: 24, depth: 12, pop: 1.8, crevasse: true },
    { d: 1860, height: 1.4, gap: 26, depth: 12, pop: 2, crevasse: true },
  ],
  rollers: [{ from: 160, to: 300, wave: 46, amp: 1 }, { from: 1040, to: 1170, wave: 40, amp: 1.1 }],
  decor: [
    ['serac', 180, -22, { s: 2.6 }], ['serac', 520, 24, { s: 3 }], ['serac', 1080, -24, { s: 2.8 }],
    ['serac', 1500, 22, { s: 3.2 }], ['serac', 1660, -22, { s: 2.6 }], ['serac', 1820, 22, { s: 3 }],
  ],
  zones: [[160, 'First Pitch'], [320, 'Flats'], [470, 'Ice Pitch'], [610, 'The Rise'], [880, 'Serac Rib'], [1040, 'Steep Ice'], [1170, 'Long Flat'], [1440, 'Last Pitch'], [1990, 'The Ladder']],
}

export const expertTracks = [knifeEdge, hairpinWall, theBraids, gauntlet, longTraverse]

// Ordered easiest to hardest (level 1 to 15). Daily.mjs features one per day.
export const tracks = [foxRun, larch, kickerCanyon, frozenFalls, moonlight, avalancheAlley, widowmaker, crevasseField, pillowLine, summitLine, ...expertTracks]
