// Scenery for Sunridge, written as plain data for the graphics library.
// Gameplay objects (gates, glade trees, rollers) come from the level so the
// art always matches what the race logic checks.
export function sunridgeArt({ length, gates, trees, rollers }) {
  return {
    theme: 'alpineDay',
    terrain: { width: 64, pisteHalf: 18 },
    scatter: [
      { prop: 'pine', count: 30, offset: [24, 44], vary: { h: [5, 15] }, from: 0 },
      { prop: 'pine', count: 14, offset: [44, 62], vary: { h: [9, 18] }, from: -40, seed: 5 },
      { prop: 'rock', count: 3, offset: [21, 36], vary: { s: [0.5, 1.6] }, from: 10, seed: 9 },
      { prop: 'bush', count: 10, offset: [19, 32], vary: { s: [0.6, 1.3] }, from: 10, seed: 21 },
      { prop: 'pistePole', every: 20, phase: 10, offset: [18, 18], from: 10 },
    ],
    placements: [
      { prop: 'startGate', d: 6, x: 0, half: 6 },
      { prop: 'cabin', d: 16, x: -23, ry: 0.45, s: 1.1 },
      { prop: 'cabin', d: length + 20, x: 26, ry: -0.5, s: 1.2 },
      { prop: 'finishArch', d: length, x: 0, half: 18 },
      ...gates.map((g) => ({
        prop: 'slalomGate',
        d: -g.z,
        x: g.x,
        side: g.side,
        color: g.side === 'LEFT' ? 'red' : 'blue',
      })),
      ...trees.map((t) => ({ prop: 'pine', d: -t.z, x: t.x, h: 7.5 })),
      ...rollers.map((d) => ({ prop: 'crestLine', d, x: 0 })),
    ],
  }
}
