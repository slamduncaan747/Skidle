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
  tagline: 'Big S-bends, a tree run and a kicker to finish',
  tip: 'The Fox Hole cuts both bends but the trees will not move for you.',
  theme: 'alpineDay',
  seed: 11,
  length: 1300,
  half: 12,
  grade: [[0, 0.27], [160, 0.23], [480, 0.25], [700, 0.21], [960, 0.27], [1180, 0.22]],
  path: [[0, 0], [90, 0], [170, -14], [320, 46], [470, -6], [560, -6], [640, 14], [760, 14], [900, -18], [1040, 6], [1300, 0]],
  lanes: [
    {
      id: 'fox',
      name: 'Fox Hole',
      half: 4.5,
      path: [[180, -12], [250, -2], [400, 2], [460, -4]],
    },
  ],
  gates: [
    [120, -3], [175, 3], [250, -3], [320, 3], [400, -3], [470, 0],
    [250, 0, 'fox', 3.5], [320, 0, 'fox', 3.5], [400, 0, 'fox', 3.5],
    [560, -3, 'main', 3.5], [610, 3], [700, 0], [830, -2, 'main', 3.5], [900, 3], [980, -3], [1060, 0], [1220, 0],
  ],
  trees: [[230, -2, 'fox'], [275, 2.2, 'fox'], [300, -1.5, 'fox'], [350, 2, 'fox'], [375, -2.2, 'fox'], [425, 1.8, 'fox']],
  rollers: [{ from: 640, to: 790, wave: 50, amp: 1.3 }],
  jumps: [{ d: 1130, height: 2.6 }],
  zones: [[160, 'Fox Drop'], [480, 'The Esses'], [640, 'Hollow'], [790, 'Rollers'], [1100, 'Larch Bend'], [1300, 'Last Kicker']],
}


export const widowmaker = {
  id: 'widowmaker',
  name: 'Widowmaker',
  tagline: 'Steep dusk descent with a cliff gap for the brave',
  tip: 'The Widow Gap needs every bit of speed. Come in slow and you swim.',
  theme: 'dusk',
  seed: 23,
  length: 1380,
  half: 11,
  grade: [[0, 0.3], [140, 0.26], [420, 0.31], [600, 0.22], [860, 0.29], [1100, 0.24]],
  path: [[0, 0], [70, 0], [200, -26], [330, 22], [440, 22], [540, -58], [640, -58], [730, 4], [820, 18], [960, -16], [1100, 12], [1240, -6], [1380, 0]],
  ice: [[420, 600]],
  lanes: [
    {
      id: 'gap',
      name: 'Widow Gap',
      half: 5,
      path: [[450, 16], [500, 10], [640, 6], [740, 4]],
    },
  ],
  gates: [
    [110, -3], [200, 3, 'main', 3.5], [270, 0], [330, -3, 'main', 3.5], [440, 3],
    [520, -4], [660, 0], [700, 0],
    [520, 0, 'gap'], [660, 0, 'gap'], [700, 0, 'gap'],
    [760, 3], [820, -3, 'main', 3.5], [890, 3], [960, 3, 'main', 3.5], [1030, -3], [1100, -3, 'main', 3.5], [1170, 3], [1240, 0], [1320, 0],
  ],
  jumps: [{ d: 560, lane: 'gap', height: 1.8, gap: 26, depth: 8, pop: 3.6 }],
  rollers: [{ from: 1120, to: 1260, wave: 46, amp: 1.2 }],
  zones: [[140, 'Cornice'], [440, 'Switchbacks'], [700, 'Ice Shelf'], [1100, 'Larch Steeps'], [1380, 'Runout']],
}

export const whiteout = {
  id: 'whiteout',
  name: 'Whiteout',
  tagline: 'Read the flags. The fog will not help you.',
  tip: 'The Powder Stash is short but deep. Hold a tuck through it.',
  theme: 'storm',
  seed: 31,
  length: 1240,
  half: 10,
  forest: 0.45,
  grade: [[0, 0.25], [200, 0.27], [520, 0.22], [760, 0.28], [1000, 0.24]],
  path: [[0, 0], [60, 0], [140, 16], [220, -16], [300, 16], [380, -16], [460, 0], [560, 44], [700, 44], [820, -6], [900, 14], [980, -14], [1060, 10], [1240, 0]],
  lanes: [
    {
      id: 'stash',
      name: 'Powder Stash',
      half: 6,
      powder: [[600, 645]],
      path: [[470, 4], [540, 2], [700, 2], [800, -2]],
    },
  ],
  gates: [
    [100, 3], [140, 3, 'main', 3.2], [180, 0], [220, -3, 'main', 3.2], [260, 0], [300, 3, 'main', 3.2], [340, 0], [380, -3, 'main', 3.2], [420, 0],
    [600, 0], [600, 0, 'stash'], [700, 0], [700, 0, 'stash'],
    [820, 0], [860, 0], [900, 3, 'main', 3.2], [940, 0], [980, -3, 'main', 3.2], [1020, 0], [1060, 3, 'main', 3.2], [1140, 0], [1200, 0],
  ],
  rollers: [{ from: 560, to: 760, wave: 40, amp: 1.1 }],
  zones: [[100, 'Drop In'], [460, 'Flag Alley'], [800, 'The Fold'], [1100, 'Blind Gates'], [1240, 'Home']],
}

export const moonlight = {
  id: 'moonlight',
  name: 'Moonlight Couloir',
  tagline: 'A narrow night couloir and two big airs',
  tip: 'The couloir narrows to a few metres. Small, early turns.',
  theme: 'night',
  seed: 47,
  length: 1420,
  half: [[0, 12], [300, 12], [360, 5.5], [520, 5.5], [580, 12]],
  grade: [[0, 0.24], [300, 0.33], [560, 0.22], [800, 0.25], [1060, 0.28], [1250, 0.22]],
  path: [[0, 0], [80, 0], [200, 20], [300, 6], [380, 0], [440, 5], [500, -3], [600, -20], [720, 10], [860, 12], [980, -38], [1120, 10], [1260, -4], [1420, 0]],
  ice: [[360, 520]],
  lanes: [
    {
      id: 'spine',
      name: 'Moon Spine',
      half: 4.5,
      path: [[880, 6], [930, 0], [1040, 0], [1110, 4]],
    },
  ],
  gates: [
    [120, 3], [200, -3, 'main', 3.5], [260, 3], [330, 0],
    [430, 0, 'main', 3.5], [490, 0, 'main', 3.5],
    [600, 3], [660, 0], [720, -3, 'main', 3.5], [790, 0],
    [940, 0], [940, 0, 'spine', 3.2], [1000, 0], [1000, 0, 'spine', 3.2],
    [1120, -3, 'main', 3.5], [1190, 0], [1260, 3], [1340, 0],
  ],
  trees: [[960, 1.8, 'spine'], [985, -1.8, 'spine'], [1025, 1.6, 'spine']],
  jumps: [{ d: 820, height: 3.2, pop: 3 }, { d: 1300, height: 3 }],
  rollers: [{ from: 1140, to: 1260, wave: 40, amp: 1 }],
  zones: [[300, 'Moon Bowl'], [560, 'The Couloir'], [860, 'Night Kicker'], [1120, 'Spine Fork'], [1420, 'Last Air']],
}

export const glacier = {
  id: 'glacier',
  name: 'Glacier Tongue',
  tagline: 'Blue ice, a crevasse to clear and a glassy chute',
  tip: 'Clear the crevasse on the main line. The Blue Chute is all ice.',
  theme: 'alpineDay',
  seed: 59,
  length: 1360,
  half: 13,
  forest: 0.3,
  grade: [[0, 0.25], [180, 0.22], [420, 0.27], [640, 0.2], [900, 0.26], [1150, 0.23]],
  path: [[0, 0], [80, 0], [220, -24], [360, 24], [480, 0], [600, 0], [740, 40], [880, 40], [1000, -10], [1120, 14], [1260, 0], [1360, 0]],
  ice: [[180, 360], [660, 760], [1040, 1160]],
  lanes: [
    {
      id: 'chute',
      name: 'Blue Chute',
      half: 4.5,
      ice: [[690, 900]],
      path: [[680, 20], [740, 8], [850, 6], [930, 18]],
    },
  ],
  gates: [
    [140, -3], [220, 3, 'main', 3.5], [290, 0], [360, -3, 'main', 3.5], [430, 0],
    [640, 0], [760, -3], [760, 0, 'chute', 3.2], [850, 3], [850, 0, 'chute', 3.2],
    [960, 0], [1040, 3, 'main', 3.5], [1120, -3, 'main', 3.5], [1200, 0], [1300, 0],
  ],
  jumps: [{ d: 540, height: 1.8, gap: 20, depth: 9, pop: 3.4 }],
  rollers: [{ from: 1170, to: 1290, wave: 40, amp: 1 }],
  zones: [[180, 'Moraine'], [480, 'Ice Tongue'], [620, 'Crevasse'], [940, 'Serac Bend'], [1360, 'Glacier Foot']],
}

export const larch = {
  id: 'larch',
  name: 'Larch Labyrinth',
  tagline: 'Three lines through the forest. Pick one.',
  tip: 'Left is short and tight, right is long and smooth, the middle is pure trees.',
  theme: 'dusk',
  seed: 71,
  length: 1320,
  half: 11,
  forest: 0.75,
  grade: [[0, 0.26], [200, 0.24], [500, 0.27], [800, 0.22], [1050, 0.27]],
  path: [[0, 0], [80, 0], [200, 22], [320, 44], [460, 44], [600, 0], [760, -18], [900, 10], [1040, -12], [1180, 4], [1320, 0]],
  lanes: [
    {
      id: 'left',
      name: 'Needle Line',
      half: 4,
      path: [[120, 4], [200, -4], [330, -6], [470, 2], [560, 2]],
    },
    {
      id: 'middle',
      name: 'Larch Gully',
      half: 6,
      path: [[170, 16], [250, 16], [440, 16], [540, 14]],
    },
  ],
  gates: [
    [110, 0], [300, 0], [300, 0, 'left', 3], [300, 0, 'middle'], [420, 0], [420, 0, 'left', 3], [420, 0, 'middle'],
    [600, -3, 'main', 3.5], [680, 3], [760, 0, 'main', 3.5], [830, -3], [900, 3, 'main', 3.5], [970, 0], [1040, -3, 'main', 3.5], [1110, 3], [1180, 0], [1260, 0],
  ],
  trees: [
    [230, 2, 'left'], [270, -2, 'left'], [350, 2, 'left'], [385, -1.8, 'left'], [450, 1.8, 'left'],
    [280, -3, 'middle'], [330, 0.5, 'middle'], [375, -3, 'middle'], [400, 0.5, 'middle'], [450, -3.5, 'middle'], [470, 2, 'middle'],
  ],
  jumps: [{ d: 1220, height: 2.6 }],
  rollers: [{ from: 620, to: 760, wave: 46, amp: 1.2 }],
  zones: [[160, 'Trailhead'], [560, 'The Labyrinth'], [780, 'Rollers'], [1180, 'Larch Esses'], [1320, 'Finish Kicker']],
}

export const summit = {
  id: 'summit',
  name: 'Summit Sunday',
  tagline: 'The long one. Every trick on the mountain.',
  tip: 'Three shortcuts, one gap, ice and trees. Plan your line before you drop.',
  theme: 'alpineDay',
  seed: 83,
  length: 1720,
  half: 12,
  grade: [[0, 0.28], [180, 0.24], [480, 0.27], [760, 0.21], [1000, 0.28], [1300, 0.23], [1560, 0.26]],
  path: [[0, 0], [80, 0], [220, 40], [380, -40], [520, 0], [620, 0], [760, -44], [900, -44], [1040, 6], [1180, 40], [1320, -6], [1440, -6], [1560, 22], [1720, 0]],
  ice: [[560, 700]],
  lanes: [
    { id: 'ridge', name: 'Ridge Cut', half: 4.5, path: [[180, 28], [260, 8], [360, -14], [420, -28]] },
    { id: 'drop', name: 'Eagle Drop', half: 5, path: [[640, -6], [700, -6], [860, -10], [980, -16]] },
    { id: 'woods', name: 'Hermit Woods', half: 4.5, path: [[1080, 14], [1160, 8], [1260, 2], [1330, -4]] },
  ],
  gates: [
    [130, 0], [220, -3, 'main', 3.5], [220, 0, 'ridge'], [300, 0], [300, 0, 'ridge', 3.5], [380, 3, 'main', 3.5], [380, 0, 'ridge'], [460, 0],
    [560, 0], [640, 0], [760, 3], [760, 0, 'drop'], [850, 0], [850, 0, 'drop'], [960, 0], [960, 0, 'drop'],
    [1040, 0], [1180, -3, 'main', 3.5], [1180, 0, 'woods', 3.5], [1260, 0], [1260, 0, 'woods', 3.5],
    [1380, 0], [1460, 3, 'main', 3.5], [1560, -3, 'main', 3.5], [1640, 0], [1690, 0],
  ],
  trees: [[1140, 2, 'woods'], [1205, -1.8, 'woods'], [1235, 1.8, 'woods'], [1290, -2, 'woods'], [235, 1.8, 'ridge'], [330, -1.8, 'ridge']],
  jumps: [{ d: 720, lane: 'drop', height: 1.8, gap: 24, depth: 8, pop: 3.6 }, { d: 1500, height: 2.8 }],
  rollers: [{ from: 900, to: 1040, wave: 46, amp: 1.2 }],
  zones: [[180, 'Summit'], [520, 'Ridge Esses'], [700, 'Ice Shelf'], [1040, 'Eagle Bowl'], [1330, 'Hermit Woods'], [1560, 'Big Air'], [1720, 'Village']],
}

// One per weekday. Daily.mjs cycles through these and mirrors alternate weeks.
export const tracks = [foxRun, widowmaker, whiteout, moonlight, glacier, larch, summit]
