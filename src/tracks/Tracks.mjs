// The daily track pack. Every track is plain data for buildTrack (Track.mjs),
// so a level designer can write or tweak them directly. Distances (d) run
// downhill in metres; x and offsets are metres right of the lane centre.
//
// Five tracks, level 1 (green) to level 5 (double black). Each step narrows
// the lanes, shrinks the gates, steepens the pitch and adds hazards.
//
// Design rules that keep them hard and fun:
// - Every branch lane is a real choice: shorter or faster, but riskier.
// - Gates set the rhythm. Tight gates (r < 4) fly red and punish a lazy line.
// - Each track has one signature feature and a distinct light.

// Piste colours for levels 1 to 5.
export const difficulty = [
  ['Green', '#2f9d5b'],
  ['Blue', '#2f6fd0'],
  ['Red', '#d8453b'],
  ['Black', '#1d222b'],
  ['Double black', '#1d222b'],
]

export const foxRun = {
  id: 'fox-run',
  name: 'Fox Run',
  level: 1,
  tagline: 'Wide, sunny and forgiving. Learn the flags, the side hits and the Fox Hole.',
  tip: 'Pass between each pair of flags. The Fox Hole cuts the big bend.',
  theme: 'alpineDay',
  seed: 11,
  length: 1260,
  half: 13,
  forest: 0.5,
  grade: [[0, 0.22], [400, 0.24], [820, 0.22], [1100, 0.25]],
  path: [
    [0, 0], [60, 0], [130, 14], [200, -14], [270, 14], [340, -10], [400, 0], [480, 0],
    [560, 26], [660, 26], [740, 0], [820, 0], [890, 12], [960, -12], [1030, 10], [1100, 0], [1260, 0],
  ],
  lanes: [{ id: 'fox', name: 'Fox Hole', half: 5.5, path: [[490, -2], [530, -4], [700, -4], [740, -2]] }],
  gates: [
    [60, 0], [130, 0], [200, 0], [270, 0], [340, 0],
    [560, 0], [560, 0, 'fox'], [660, 0], [660, 0, 'fox'],
    [890, 0], [960, 0], [1030, 0], [1240, 0],
  ],
  bonus: [[417, -6, 'main', 3.5, 'air'], [792, 6, 'main', 3.5, 'air'], [1215, 0, 'main', 4, 'air']],
  trees: [[590, -1.8, 'fox'], [640, 2, 'fox']],
  jumps: [
    { d: 405, offset: -6, width: 4, height: 1.4, pop: 1.4 },
    { d: 780, offset: 6, width: 4, height: 1.4, pop: 1.4 },
    { d: 1200, height: 2.4, pop: 2.6 },
  ],
  rollers: [{ from: 1110, to: 1190, wave: 40, amp: 1 }],
  cabins: [[610, 52, 0.4], [250, -34, -0.3]],
  zones: [[60, 'Fox Drop'], [400, 'Meadow Esses'], [480, 'Side Hit'], [740, 'Fox Bend'], [820, 'Side Hit'], [1100, 'Larch Esses'], [1260, 'Last Kicker']],
}

export const widowmaker = {
  id: 'widowmaker',
  name: 'Widowmaker',
  level: 5,
  tagline: 'Steep, narrow and mean. Cornice, hairpins, two gaps, a cliff and a crevasse.',
  tip: 'Tiny gates, ice and gaps that swallow the slow. Finishing clean is the achievement.',
  theme: 'goldenHour',
  seed: 23,
  length: 1600,
  half: 9,
  forest: 0.55,
  grade: [[0, 0.32], [120, 0.29], [520, 0.33], [700, 0.27], [960, 0.31], [1150, 0.28], [1420, 0.25]],
  path: [
    [0, 0], [70, 0], [140, -36], [215, -4], [290, -36], [365, -4], [440, -34], [500, 0], [540, 0],
    [580, 8], [620, -8], [660, 8], [700, 0], [720, 0], [800, -50], [880, -50], [960, 0], [1000, 0], [1110, 0],
    [1150, 10], [1190, -10], [1230, 10], [1270, -10], [1310, 10], [1350, -8], [1400, 0], [1600, 0],
  ],
  ice: [[520, 700]],
  lanes: [
    { id: 'goat', name: 'Goat Path', half: 3, ice: [[200, 320]], path: [[75, 4], [125, 12], [460, 12], [500, 3]] },
    { id: 'gap', name: 'Widow Gap', half: 4.5, path: [[725, -3], [760, -6], [915, -6], [960, -2]] },
    { id: 'stairs', name: 'The Stairs', half: 3.5, path: [[990, 3], [1025, 20], [1085, 20], [1110, 3]] },
  ],
  gates: [
    [62, 0, 'main', 3],
    [140, 3, 'main', 3], [215, -3, 'main', 3], [290, 3, 'main', 3], [365, -3, 'main', 3], [440, 3, 'main', 3],
    [140, 0, 'goat', 2.8], [215, 0, 'goat', 2.8], [290, 0, 'goat', 2.8], [365, 0, 'goat', 2.8], [440, 0, 'goat', 2.8],
    [580, -2, 'main', 2.8], [620, 2, 'main', 2.8], [660, -2, 'main', 2.8], [700, 0, 'main', 3],
    [775, 3, 'main', 2.8], [775, 0, 'gap', 3], [880, 3, 'main', 2.8], [880, 0, 'gap', 3],
    [1010, 0, 'main', 2.8], [1010, 0, 'stairs', 3], [1122, 0, 'main', 3],
    [1150, -2.5, 'main', 2.8], [1190, 2.5, 'main', 2.8], [1230, -2.5, 'main', 2.8], [1270, 2.5, 'main', 2.8],
    [1310, -2.5, 'main', 2.8], [1350, 2.5, 'main', 2.8], [1585, 0, 'main', 3.5],
  ],
  bonus: [[805, 0, 'gap', 3, 'air'], [840, 6, 'main', 2.5], [1062, 0, 'main', 3, 'air'], [1535, 0, 'main', 3, 'air']],
  trees: [[180, 1.3, 'goat'], [250, -1.3, 'goat'], [330, 1.3, 'goat'], [400, -1.3, 'goat']],
  jumps: [
    { d: 45, kind: 'drop', height: 4, run: 30 },
    { d: 790, lane: 'gap', height: 1.8, gap: 28, depth: 10, pop: 3.6 },
    { d: 1050, kind: 'drop', height: 4.5, gap: 16, depth: 5, pop: 1.6 },
    { d: 1520, height: 1.6, gap: 18, depth: 9, pop: 3 },
  ],
  moguls: [[1410, 1470]],
  cabins: [[600, -30, 0.6], [1180, 34, -0.5]],
  zones: [[100, 'Cornice'], [500, 'Hairpins'], [710, 'Ice Shelf'], [970, 'Widow Bend'], [1130, 'The Step'], [1400, 'Knife Esses'], [1480, 'Bumps'], [1600, 'Crevasse']],
}

export const whiteout = {
  id: 'whiteout',
  name: 'Whiteout',
  level: 3,
  tagline: 'Ten flags in a row, blind bumps and trees in the fog',
  tip: 'Read the flags, not the horizon. Stand up in the bumps, then pop the last crest for a bonus.',
  theme: 'storm',
  seed: 31,
  length: 1420,
  half: 10,
  forest: 0.5,
  grade: [[0, 0.26], [60, 0.24], [480, 0.27], [860, 0.23], [1100, 0.27]],
  path: [
    [0, 0], [60, 0], [100, 10], [140, -10], [180, 10], [220, -10], [260, 10], [300, -10], [340, 10], [380, -10], [420, 8], [460, 0],
    [520, 0], [620, 48], [740, 48], [840, 0], [1080, 0],
    [1130, -8], [1180, 8], [1230, -8], [1280, 6], [1420, 0],
  ],
  lanes: [
    { id: 'stash', name: 'Powder Stash', half: 5, powder: [[620, 670]], path: [[530, 2], [580, 2], [780, 2], [830, 2]] },
    { id: 'chute', name: 'Fog Chute', half: 3.5, path: [[1090, 2], [1120, 14], [1260, 14], [1300, 4]] },
  ],
  gates: [
    [100, -3, 'main', 3.2], [140, 3, 'main', 3.2], [180, -3, 'main', 3.2], [220, 3, 'main', 3.2], [260, -3, 'main', 3.2],
    [300, 3, 'main', 3.2], [340, -3, 'main', 3.2], [380, 3, 'main', 3.2], [420, 0, 'main', 3.2],
    [620, -3], [620, 0, 'stash'], [740, -3], [740, 0, 'stash'],
    [900, 0], [1080, 0],
    [1130, 3, 'main', 3.2], [1130, 0, 'chute'], [1180, -3, 'main', 3.2], [1180, 0, 'chute'], [1230, 3, 'main', 3.2], [1230, 0, 'chute'],
    [1360, 0],
  ],
  bonus: [[1046, 0, 'main', 4, 'air'], [680, 8, 'main', 3]],
  trees: [
    [640, -2, 'stash'], [700, 2, 'stash'], [745, -2, 'stash'],
    [1150, -1.2, 'chute'], [1205, 1.2, 'chute'],
  ],
  moguls: [[870, 960]],
  rollers: [{ from: 960, to: 1070, wave: 36, amp: 1.2 }],
  zones: [[60, 'Drop In'], [460, 'Flag Alley'], [860, 'The Fold'], [960, 'Blind Bumps'], [1080, 'Rollers'], [1420, 'Ghost Trees']],
}

export const moonlight = {
  id: 'moonlight',
  name: 'Moonlight Couloir',
  level: 4,
  tagline: 'An icy couloir, a cave of ice and a moon jump to finish',
  tip: 'Small early turns in the couloir. The Ice Cave is fast and narrow. Send the Moon Jump.',
  theme: 'night',
  seed: 47,
  length: 1520,
  half: [[0, 10], [290, 10], [340, 5], [540, 5], [590, 10]],
  grade: [[0, 0.25], [280, 0.32], [560, 0.23], [860, 0.26], [1180, 0.24], [1380, 0.28]],
  path: [
    [0, 0], [80, 0], [140, 14], [200, -14], [260, 6], [300, 0],
    [360, -3], [420, 3], [480, -3], [540, 0], [580, 0], [660, -34], [740, -34], [810, 6], [850, 6],
    [940, 4], [1010, -26], [1090, -26], [1160, 0], [1340, 0], [1520, 0],
  ],
  ice: [[340, 540]],
  lanes: [
    { id: 'cave', name: 'Ice Cave', half: 5, ice: [[620, 790]], path: [[585, -2], [620, -6], [780, -6], [810, 4]] },
    { id: 'spine', name: 'Moon Spine', half: 4, path: [[950, 6], [990, 12], [1110, 12], [1160, 4]] },
  ],
  gates: [
    [140, -3, 'main', 3], [200, 3, 'main', 3], [260, -3, 'main', 3],
    [360, 0, 'main', 2.8], [420, 0, 'main', 2.8], [480, 0, 'main', 2.8],
    [660, 2, 'main', 3.2], [660, 0, 'cave', 3.2], [740, 2, 'main', 3.2], [740, 0, 'cave', 3.2],
    [1010, 2, 'main', 3.2], [1010, 0, 'spine', 3], [1090, 2, 'main', 3.2], [1090, 0, 'spine', 3],
    [1345, 0, 'main', 3.5], [1470, 0, 'main', 3.5],
  ],
  bonus: [[875, 0, 'main', 3.5, 'air'], [1212, -6, 'main', 3, 'air'], [1295, 6, 'main', 3, 'air'], [1418, 0, 'main', 3.5, 'air']],
  trees: [[1030, 1.6, 'spine'], [1060, -1.6, 'spine'], [1085, 1.4, 'spine']],
  jumps: [
    { d: 860, height: 1.8, gap: 20, depth: 8, pop: 3.4 },
    { d: 1200, offset: -6, width: 3.5, height: 1.6, pop: 1.6 },
    { d: 1283, offset: 6, width: 3.5, height: 1.6, pop: 1.6 },
    { d: 1400, height: 4.5, run: 22, pop: 3.4 },
  ],
  tunnels: [[630, 770, 'cave']],
  zones: [[290, 'Moon Bowl'], [560, 'The Couloir'], [850, 'Ice Cave'], [940, 'Night Kicker'], [1170, 'Moon Spine'], [1380, 'Side Hits'], [1520, 'Moon Jump']],
}

export const larch = {
  id: 'larch',
  name: 'Larch Labyrinth',
  level: 2,
  tagline: 'Three lines through the forest, a village of cabins and hip jumps',
  tip: 'Needle Line is short and full of trees. Larch Gully is wider. The main line goes the long way round.',
  theme: 'dusk',
  seed: 71,
  length: 1340,
  half: 11,
  forest: 0.75,
  grade: [[0, 0.26], [160, 0.24], [560, 0.27], [720, 0.23], [900, 0.27], [1180, 0.24]],
  path: [
    [0, 0], [50, 0], [100, 12], [150, -6], [200, 14], [270, 42], [470, 42], [560, 0],
    [700, 0], [760, -14], [820, 14], [880, 0],
    [960, 12], [1010, -12], [1060, 12], [1110, -12], [1160, 8], [1210, 0], [1340, 0],
  ],
  lanes: [
    { id: 'needle', name: 'Needle Line', half: 3.5, path: [[155, -4], [200, -2], [520, -2], [565, 2]] },
    { id: 'gully', name: 'Larch Gully', half: 5, path: [[205, 14], [250, 20], [480, 20], [545, 8]] },
  ],
  gates: [
    [100, -3, 'main', 3.5], [150, 3, 'main', 3.5],
    [300, 0], [300, 0, 'needle', 3], [300, 0, 'gully'], [440, 0], [440, 0, 'needle', 3], [440, 0, 'gully'],
    [760, 3, 'main', 3.5], [820, -3, 'main', 3.5],
    [960, -2, 'main', 3.6], [1010, 2, 'main', 3.6], [1060, -2, 'main', 3.6], [1110, 2, 'main', 3.6], [1300, 0],
  ],
  bonus: [[612, -6, 'main', 3, 'air'], [692, 6, 'main', 3, 'air'], [1262, 0, 'main', 3.5, 'air'], [370, 0, 'gully', 2.5]],
  trees: [
    [230, 1.4, 'needle'], [265, -1.4, 'needle'], [330, 1.4, 'needle'], [365, -1.4, 'needle'], [400, 1.4, 'needle'], [470, -1.4, 'needle'], [500, 1.4, 'needle'],
    [275, -2.5, 'gully'], [340, 2.5, 'gully'], [395, -2.5, 'gully'], [460, 2.5, 'gully'],
  ],
  jumps: [
    { d: 600, offset: -6, width: 3.5, height: 1.6, pop: 1.6 },
    { d: 680, offset: 6, width: 3.5, height: 1.6, pop: 1.6 },
    { d: 1245, height: 2.8, pop: 3 },
  ],
  moguls: [[855, 905]],
  cabins: [[330, 72, 0.3], [360, 76, -0.4], [395, 70, 0.9], [640, -26, 0.2]],
  zones: [[160, 'Trailhead'], [560, 'The Labyrinth'], [720, 'Hip Jumps'], [920, 'Village Bumps'], [1200, 'Larch Esses'], [1340, 'Finish Kicker']],
}

// Ordered easiest to hardest (level 1 to 5). Daily.mjs features one per day.
export const tracks = [foxRun, larch, whiteout, moonlight, widowmaker]
