// The daily track pack. Every track is plain data for buildTrack (Track.mjs),
// so a level designer can write or tweak them directly. Distances (d) run
// downhill in metres; x and offsets are metres right of the lane centre.
//
// These are races, not slaloms: there are no gates. Anywhere inside the piste
// counts, so the course itself is the challenge. Walls scrub speed, trees cost
// a third of it, boulders stop you dead and a slow gap jump drops you in the pit.
//
// Five tracks, level 1 (green) to level 5 (double black), each built around
// its own idea:
//   1 Fox Run          big sweeping valley turns, rollers, a first shortcut
//   2 Larch Glade      tree skiing: pick gaps through the larches or take the cat track
//   3 Kicker Canyon    a jump line: rhythm kickers, a step down, gaps, Big Line or Chicken Run
//   4 Moonlight Gully  a narrow bobsled gully with banked turns, ice and boulders
//   5 Widowmaker       steep and narrow: cornice, hairpins, boulder field, cliff, crevasse

// Piste colours for levels 1 to 5.
export const difficulty = [
  ['Green', '#2f9d5b'],
  ['Blue', '#2f6fd0'],
  ['Red', '#d8453b'],
  ['Black', '#1d222b'],
  ['Double black', '#1d222b'],
]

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
  level: 4,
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
  level: 5,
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

// Ordered easiest to hardest (level 1 to 5). Daily.mjs features one per day.
export const tracks = [foxRun, larch, kickerCanyon, moonlight, widowmaker]
