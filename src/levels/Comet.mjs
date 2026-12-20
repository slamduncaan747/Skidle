import { cometPassArt } from './CometPassArt.mjs'
// Comet Pass. Distances and lateral offsets are in metres.
export function cometPass() {
  const length = 1340
  const bends = [
    [0, 0],
    [46, 0],
    [158, 29],
    [316, -26],
    [465, 19],
    [565, 19],
    [720, -37],
    [870, 0],
    [980, 0],
    [1110, 37],
    [1250, 0],
    [length, 0],
  ]
  function center(d) {
    for (let i = 1; i < bends.length; i++) {
      const [end, x] = bends[i],
        [start, prev] = bends[i - 1]
      if (d <= end) {
        const t = Math.max(0, (d - start) / (end - start))
        return prev + (x - prev) * t * t * (3 - 2 * t)
      }
    }
    return 0
  }
  const pads = [
    [35, 0],
    [115, 2],
    [228, -5],
    [367, 4],
    [486, 0],
    [648, -4],
    [823, 2],
    [910, -8],
    [910, 8],
    [1060, 5],
    [1208, -3],
    [1284, 0],
  ].map(([d, offset]) => ({ d, x: center(d) + offset }))
  const jumps = [510, 1148]
  function lift(d) {
    let h = 0
    for (const lip of jumps) {
      const a = d - lip
      if (a >= -16 && a <= 0) h = 3 * ((16 + a) / 16) ** 2
      if (a > 0 && a < 8) h = 3 * (1 - a / 8)
    }
    return h
  }
  function getTerrainHeight(x, z) {
    const d = -z,
      u = x - center(d)
    const edge = Math.max(0, Math.min(12, Math.abs(u) - 12))
    const elevation = 340 - 0.235 * d + 2.2 * Math.sin(d * 0.036) + lift(d)
    return (
      elevation + edge * edge * 0.055 + 0.004 * Math.min(22, Math.abs(u)) ** 2
    )
  }
  function getTerrainNormal(x, z, out) {
    const h = getTerrainHeight
    return out
      .set(h(x - 0.2, z) - h(x + 0.2, z), 0.4, h(x, z - 0.2) - h(x, z + 0.2))
      .normalize()
  }
  const gates = [
    [82, 0],
    [158, 1],
    [260, -1],
    [336, 0],
    [444, 1],
    [495, 0],
    [680, -1],
    [749, 0],
    [853, 0],
    [925, 8],
    [1005, 0],
    [1110, 0],
    [1240, -1],
    [1310, 0],
  ].map(([d, o]) => ({
    z: -d,
    x: center(d) + o,
    alternate: d === 925 ? -8 : undefined,
  }))
  const zones = [
    [180, 'Sunburst Ridge'],
    [380, 'Switchback Alley'],
    [570, 'Sky Launch'],
    [790, 'Glacier Tunnel'],
    [986, 'Twin Spires'],
    [1180, 'Comet Jump'],
    [Infinity, 'Home Stretch'],
  ]
  const level = {
    name: 'Comet Pass',
    length,
    center,
    pads,
    jumps,
    gates,
    trees: [],
    rollers: [],
    splits: [336, 550, 853, 1110],
    WORLD_HALF_WIDTH: 22,
    getTerrainHeight,
    getTerrainNormal,
    getSurfaceType: (x, z) =>
      Math.abs(x - center(-z)) > 14
        ? 'POWDER'
        : -z > 575 && -z < 768
          ? 'ICE'
          : 'GROOMED',
    getZoneName: (z) => zones.find(([end]) => -z < end)[1],
    canLaunch: () => false,
  }
  level.art = cometPassArt(level)
  return level
}
