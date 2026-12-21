// The daily track pack. Every track is plain data for buildTrack (Track.mjs),
// so a level designer can write or tweak them directly. Distances (d) run
// downhill in metres; x and offsets are metres right of the lane centre.
//
// Design rules that keep them hard and fun:
// - Every branch lane is a real choice: shorter or faster, but riskier.
// - Gates set the rhythm. Tight gates (r < 4) fly red and punish a lazy line.
// - Each track has one signature feature and a distinct light.

export const foxRun = {
  id: 'fox-run',
  name: 'Fox Run',
  tagline: 'Banked esses, a tree slalom shortcut, side hits and a gap',
  tip: 'The Fox Hole skips the esses but you slalom trees. Stand up in the bumps.',
  theme: 'alpineDay',
  seed: 11,
  length: 1400,
  half: 11,
  grade: [[0, 0.28], [100, 0.25], [480, 0.27], [700, 0.23], [900, 0.25], [1040, 0.28], [1290, 0.22]],
  path: [
    [0, 0], [50, 0], [100, 10], [150, 30], [205, 8], [260, 30], [315, 8], [370, 28], [430, 6], [480, 0],
    [560, 0], [650, 0], [730, -30], [810, -30], [890, 0], [1030, 0],
    [1080, 12], [1130, -12], [1180, 12], [1230, -12], [1280, 4], [1400, 0],
  ],
  lanes: [
    { id: 'fox', name: 'Fox Hole', half: 4.5, path: [[70, -2], [130, -12], [400, -12], [460, -2]] },
    { id: 'woodpile', name: 'Woodpile Gap', half: 5, path: [[660, -4], [700, -6], [840, -6], [880, -2]] },
    { id: 'cat', name: 'Cat Track', half: 4, path: [[890, 6], [940, 19], [990, 19], [1035, 4]] },
  ],
  gates: [
    [55, 0],
    [150, -3, 'main', 3.5], [205, 3, 'main', 3.5], [260, -3, 'main', 3.5], [315, 3, 'main', 3.5], [370, -3, 'main', 3.5],
    [150, 0, 'fox'], [205, 0, 'fox'], [260, 0, 'fox'], [315, 0, 'fox'], [370, 0, 'fox'],
    [645, 0], [730, 3], [730, 0, 'woodpile'], [810, 3], [810, 0, 'woodpile'],
    [960, 0], [960, 0, 'cat'],
    [1080, -3, 'main', 3.2], [1130, 3, 'main', 3.2], [1180, -3, 'main', 3.2], [1230, 3, 'main', 3.2], [1300, 0],
  ],
  bonus: [[502, -6, 'main', 3, 'air'], [587, 6, 'main', 3, 'air'], [770, 6, 'main', 3], [1347, 0, 'main', 3.5, 'air']],
  trees: [
    [175, -2, 'fox'], [230, 2, 'fox'], [285, -2, 'fox'], [340, 2, 'fox'], [390, -1.5, 'fox'],
  ],
  jumps: [
    { d: 490, offset: -6, width: 3.5, height: 1.6, pop: 1.6 },
    { d: 575, offset: 6, width: 3.5, height: 1.6, pop: 1.6 },
    { d: 740, lane: 'woodpile', height: 1.8, gap: 22, depth: 7, pop: 3.6 },
    { d: 1330, height: 2.8, pop: 3 },
  ],
  moguls: [[900, 1030]],
  cabins: [[770, -24, 0.4], [300, 26, -0.3]],
  zones: [[100, 'Fox Drop'], [480, 'Fox Esses'], [570, 'Side Hits'], [890, 'Woodpile Bend'], [1030, 'Bump Run'], [1290, 'Larch Esses'], [1400, 'Last Kicker']],
}

export const widowmaker = {
  id: 'widowmaker',
  name: 'Widowmaker',
  tagline: 'Cornice drop, hairpins, the Widow Gap and a cliff called the Step',
  tip: 'Drop the cornice tucked. The Goat Path skips the hairpins. Only jump the Step with speed.',
  theme: 'dusk',
  seed: 23,
  length: 1500,
  half: 11,
  grade: [[0, 0.3], [120, 0.27], [500, 0.31], [680, 0.24], [960, 0.28], [1120, 0.25], [1380, 0.22]],
  path: [
    [0, 0], [70, 0], [150, -40], [240, -6], [330, -40], [420, -6], [500, 0],
    [560, 10], [620, -10], [680, 0], [700, 0], [790, -50], [870, -50], [950, 0],
    [1000, 0], [1110, 0], [1160, 12], [1210, -12], [1260, 12], [1310, -12], [1360, 0], [1500, 0],
  ],
  ice: [[520, 680]],
  lanes: [
    { id: 'goat', name: 'Goat Path', half: 3.5, ice: [[200, 300]], path: [[75, 4], [125, 14], [440, 14], [500, 4]] },
    { id: 'gap', name: 'Widow Gap', half: 5, path: [[705, -4], [745, -8], [905, -8], [950, -2]] },
    { id: 'stairs', name: 'The Stairs', half: 4, path: [[985, 4], [1020, 22], [1080, 22], [1110, 4]] },
  ],
  gates: [
    [62, 0],
    [150, 3, 'main', 3.5], [240, -3, 'main', 3.5], [330, 3, 'main', 3.5], [420, -3, 'main', 3.5],
    [150, 0, 'goat'], [240, 0, 'goat'], [330, 0, 'goat'], [420, 0, 'goat'],
    [560, -2, 'main', 3], [620, 2, 'main', 3], [680, 0],
    [760, 3], [760, 0, 'gap'], [880, 0], [880, 0, 'gap'],
    [1010, 0], [1010, 0, 'stairs'], [1100, 0], [1100, 0, 'stairs'],
    [1160, -3, 'main', 3.2], [1210, 3, 'main', 3.2], [1260, -3, 'main', 3.2], [1310, 3, 'main', 3.2], [1440, 0],
  ],
  bonus: [[800, 0, 'gap', 3.5, 'air'], [1052, 0, 'main', 3.5, 'air'], [830, 7, 'main', 3]],
  trees: [[190, 1.6, 'goat'], [275, -1.6, 'goat'], [370, 1.6, 'goat']],
  jumps: [
    { d: 45, kind: 'drop', height: 3.5, run: 30 },
    { d: 780, lane: 'gap', height: 1.8, gap: 26, depth: 9, pop: 3.6 },
    { d: 1040, kind: 'drop', height: 4.5, gap: 16, depth: 5, pop: 1.6 },
  ],
  rollers: [{ from: 1370, to: 1450, wave: 40, amp: 1.1 }],
  cabins: [[600, -26, 0.6], [1150, 30, -0.5]],
  zones: [[100, 'Cornice'], [500, 'Hairpins'], [690, 'Ice Shelf'], [960, 'Widow Bend'], [1120, 'The Step'], [1370, 'Larch Steeps'], [1500, 'Runout']],
}

export const whiteout = {
  id: 'whiteout',
  name: 'Whiteout',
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
  tagline: 'An icy couloir, a cave of ice and a moon jump to finish',
  tip: 'Small early turns in the couloir. The Ice Cave is fast and narrow. Send the Moon Jump.',
  theme: 'night',
  seed: 47,
  length: 1520,
  half: [[0, 12], [290, 12], [340, 5.5], [540, 5.5], [590, 12]],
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
    [140, -3, 'main', 3.5], [200, 3, 'main', 3.5], [260, -3, 'main', 3.5],
    [360, 0, 'main', 3], [420, 0, 'main', 3], [480, 0, 'main', 3],
    [660, 3], [660, 0, 'cave'], [740, 3], [740, 0, 'cave'],
    [1010, 3], [1010, 0, 'spine', 3.2], [1090, 3], [1090, 0, 'spine', 3.2],
    [1345, 0], [1470, 0],
  ],
  bonus: [[875, 0, 'main', 3.5, 'air'], [1212, -6, 'main', 3, 'air'], [1295, 6, 'main', 3, 'air'], [1418, 0, 'main', 3.5, 'air']],
  trees: [[1030, 1.6, 'spine'], [1060, -1.6, 'spine'], [1085, 1.4, 'spine']],
  jumps: [
    { d: 860, height: 3 },
    { d: 1200, offset: -6, width: 3.5, height: 1.6, pop: 1.6 },
    { d: 1283, offset: 6, width: 3.5, height: 1.6, pop: 1.6 },
    { d: 1400, height: 4.5, run: 22, pop: 3.4 },
  ],
  tunnels: [[630, 770, 'cave']],
  zones: [[290, 'Moon Bowl'], [560, 'The Couloir'], [850, 'Ice Cave'], [940, 'Night Kicker'], [1170, 'Moon Spine'], [1380, 'Side Hits'], [1520, 'Moon Jump']],
}

export const glacier = {
  id: 'glacier',
  name: 'Glacier Tongue',
  tagline: 'Clear the crevasse, drop the serac, race the blue ice tunnel',
  tip: 'The crevasse is not optional: carry speed into it. The Serac Drop and Blue Chute both cut a bend.',
  theme: 'alpineDay',
  seed: 59,
  length: 1480,
  half: 12,
  forest: 0.3,
  grade: [[0, 0.26], [300, 0.24], [450, 0.27], [740, 0.23], [1060, 0.26], [1300, 0.23]],
  path: [
    [0, 0], [60, 0], [110, 12], [165, -12], [220, 12], [275, -6], [320, 0], [440, 0],
    [540, 36], [640, 36], [720, 0], [760, 0], [850, -36], [950, -36], [1040, 0],
    [1090, 10], [1140, -10], [1190, 10], [1240, 0], [1480, 0],
  ],
  ice: [[1060, 1240]],
  lanes: [
    { id: 'serac', name: 'Serac Drop', half: 5, path: [[455, -2], [500, -6], [680, -6], [720, -2]] },
    { id: 'chute', name: 'Blue Chute', half: 4.5, ice: [[790, 1010]], path: [[770, 2], [810, 6], [1000, 6], [1040, 2]] },
  ],
  gates: [
    [110, -3, 'main', 3.5], [165, 3, 'main', 3.5], [220, -3, 'main', 3.5], [275, 0],
    [420, 0], [540, -3], [540, 0, 'serac'], [640, -3], [640, 0, 'serac'],
    [850, 3], [850, 0, 'chute', 3.2], [950, 3], [950, 0, 'chute', 3.2],
    [1090, -2, 'main', 3.2], [1140, 2, 'main', 3.2], [1190, -2, 'main', 3.2], [1420, 0],
  ],
  bonus: [[360, 0, 'main', 4, 'air'], [578, 0, 'serac', 3.5, 'air'], [1292, -6, 'main', 3, 'air'], [1372, 6, 'main', 3, 'air']],
  jumps: [
    { d: 345, height: 1.8, gap: 20, depth: 9, pop: 3.4 },
    { d: 560, lane: 'serac', kind: 'drop', height: 5 },
    { d: 1280, offset: -6, width: 3.5, height: 1.6, pop: 1.6 },
    { d: 1360, offset: 6, width: 3.5, height: 1.6, pop: 1.6 },
  ],
  tunnels: [[840, 960, 'chute']],
  cabins: [[600, 22, 0.8]],
  zones: [[320, 'Moraine'], [440, 'Crevasse'], [740, 'Serac Bend'], [1050, 'Blue Chute'], [1250, 'Ice Tongue'], [1480, 'Glacier Foot']],
}

export const larch = {
  id: 'larch',
  name: 'Larch Labyrinth',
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
    [960, -3, 'main', 3.2], [1010, 3, 'main', 3.2], [1060, -3, 'main', 3.2], [1110, 3, 'main', 3.2], [1300, 0],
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

export const summit = {
  id: 'summit',
  name: 'Summit Sunday',
  tagline: 'The long one: cornice, esses, gaps, bumps, a cave and a ski jump',
  tip: 'Four shortcuts, two gaps, an ice cave and a ski jump. Plan your line before you drop.',
  theme: 'alpineDay',
  seed: 83,
  length: 1820,
  half: 12,
  grade: [[0, 0.3], [120, 0.26], [520, 0.27], [760, 0.22], [1000, 0.27], [1300, 0.24], [1560, 0.28]],
  path: [
    [0, 0], [70, 0], [120, 12], [170, -12], [220, 12], [270, -12], [320, 0],
    [360, 0], [440, 40], [520, 40], [600, 0], [640, 0], [730, -44], [820, -44], [900, 0],
    [1000, 0], [1080, 36], [1160, 36], [1240, 0],
    [1300, -10], [1350, 10], [1400, -10], [1450, 10], [1500, 0], [1820, 0],
  ],
  ice: [[620, 700]],
  lanes: [
    { id: 'ridge', name: 'Ridge Cut', half: 4.5, path: [[370, -2], [410, -6], [560, -6], [600, -2]] },
    { id: 'eagle', name: 'Eagle Gap', half: 5, path: [[650, 2], [690, 6], [860, 6], [900, 2]] },
    { id: 'cat', name: 'Cat Track', half: 4, path: [[905, -4], [930, -20], [975, -20], [1000, -4]] },
    { id: 'cave', name: 'Hermit Cave', half: 4.5, ice: [[1080, 1200]], path: [[1010, -2], [1050, -6], [1200, -6], [1240, -2]] },
  ],
  gates: [
    [120, -3, 'main', 3.5], [170, 3, 'main', 3.5], [220, -3, 'main', 3.5], [270, 3, 'main', 3.5],
    [440, -3], [440, 0, 'ridge'], [520, -3], [520, 0, 'ridge'],
    [730, 3], [730, 0, 'eagle'], [820, 3], [820, 0, 'eagle'],
    [970, 0], [970, 0, 'cat'],
    [1080, -3], [1080, 0, 'cave'], [1160, -3], [1160, 0, 'cave'],
    [1300, 3, 'main', 3.2], [1350, -3, 'main', 3.2], [1400, 3, 'main', 3.2], [1450, -3, 'main', 3.2], [1540, 0], [1760, 0],
  ],
  bonus: [[60, 0, 'main', 4, 'air'], [790, 0, 'eagle', 3.5, 'air'], [470, 8, 'main', 3], [1700, 0, 'main', 3.5, 'air']],
  trees: [[430, 1.8, 'ridge'], [470, -1.8, 'ridge'], [510, 1.8, 'ridge'], [545, -1.6, 'ridge']],
  jumps: [
    { d: 40, kind: 'drop', height: 3.5, run: 28 },
    { d: 760, lane: 'eagle', height: 1.8, gap: 24, depth: 8, pop: 3.6 },
    { d: 1680, height: 5, run: 24, pop: 3.6 },
  ],
  moguls: [[920, 1020]],
  rollers: [{ from: 1560, to: 1660, wave: 40, amp: 1.2 }],
  tunnels: [[1090, 1190, 'cave']],
  cabins: [[480, 22, 0.4], [1120, 24, -0.6], [1600, -30, 0.3]],
  zones: [[120, 'Cornice'], [330, 'Summit Esses'], [620, 'Ridge Bend'], [900, 'Eagle Bowl'], [1000, 'Bumps'], [1250, 'Hermit Cave'], [1520, 'Larch Esses'], [1820, 'Ski Jump']],
}

// One per weekday. Daily.mjs cycles through these and mirrors alternate weeks.
export const tracks = [foxRun, widowmaker, whiteout, moonlight, glacier, larch, summit]
