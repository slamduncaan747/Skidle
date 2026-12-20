// Part catalogue for the skier rig. Each builder returns an Object3D in its socket's space.
// Sockets: head (head centre), chest (lower spine), back (chest space), ski (per side), pole (per hand).

function partBox(w, h, d, mat, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
  mesh.position.set(x, y, z)
  return mesh
}
function partGroup(...children) {
  const g = new THREE.Group()
  if (children.length) g.add(...children)
  return g
}

function bibTexture(n, colors) {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 48
  const g = c.getContext('2d')
  g.fillStyle = '#f8fafc'
  g.fillRect(0, 0, 64, 48)
  g.fillStyle = colors.jacket
  g.fillRect(0, 0, 64, 7)
  g.fillStyle = '#0f172a'
  g.font = 'bold 32px sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(String(n), 32, 28)
  return new THREE.CanvasTexture(c)
}

export const riderParts = {
  headwear: {
    helmet: (m) => {
      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.255, 14, 10), m.helmet)
      shell.scale.set(1, 0.95, 1.06)
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.258, 0.258, 0.06, 18), m.accent)
      band.position.y = 0.005
      return partGroup(shell, band)
    },
    beanie: (m) => {
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.25, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
        m.helmet,
      )
      cap.position.y = 0.02
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.255, 0.08, 16), m.accent)
      cuff.position.y = 0.02
      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), m.accent)
      pom.position.y = 0.29
      return partGroup(cap, cuff, pom)
    },
    flaps: (m) => {
      const g = riderParts.headwear.helmet(m)
      for (const side of [-1, 1]) g.add(partBox(0.05, 0.18, 0.14, m.accent, side * 0.24, -0.1, 0.01))
      return g
    },
  },
  eyewear: {
    goggles: (m) => {
      const lens = partBox(0.34, 0.12, 0.08, m.lens, 0, 0.01, -0.22)
      const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.262, 0.262, 0.07, 18), m.gloves)
      strap.position.y = 0.01
      return partGroup(lens, strap)
    },
    visor: (m) => {
      const shield = new THREE.Mesh(
        new THREE.CylinderGeometry(0.27, 0.27, 0.17, 16, 1, true, Math.PI * 0.68, Math.PI * 0.64),
        m.lens,
      )
      shield.position.y = -0.01
      return partGroup(shield)
    },
    none: () => partGroup(),
  },
  top: {
    jacket: (m) =>
      partGroup(
        partBox(0.62, 0.74, 0.36, m.jacket, 0, 0.24, 0.02),
        partBox(0.63, 0.095, 0.375, m.accent, 0, 0.42, 0.02),
        partBox(0.35, 0.23, 0.06, m.helmet, 0, 0.2, 0.215),
      ),
    suit: (m) =>
      partGroup(
        partBox(0.54, 0.72, 0.32, m.jacket, 0, 0.24, 0.02),
        partBox(0.04, 0.72, 0.33, m.accent, -0.26, 0.24, 0.02),
        partBox(0.04, 0.72, 0.33, m.accent, 0.26, 0.24, 0.02),
      ),
    vest: (m) =>
      partGroup(
        partBox(0.56, 0.74, 0.32, m.accent, 0, 0.24, 0.02),
        partBox(0.6, 0.5, 0.36, m.jacket, 0, 0.32, 0.02),
      ),
  },
  back: {
    pack: (m) =>
      partGroup(
        partBox(0.41, 0.48, 0.18, m.helmet, 0, 0.27, 0.27),
        partBox(0.13, 0.048, 0.04, m.accent, 0, 0.42, 0.37),
      ),
    scarf: (m) => {
      const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.1, 12), m.accent)
      wrap.position.set(0, 0.64, 0.01)
      const tail = partBox(0.1, 0.42, 0.03, m.accent, 0.08, 0.47, 0.3)
      tail.rotation.x = -0.9 // hangs from the neck and trails back
      return partGroup(wrap, tail)
    },
    none: () => partGroup(),
  },
  skis: {
    race: (m) => {
      const base = partBox(0.11, 0.045, 1.85, m.skis, 0, 0.02, 0)
      const tip = partBox(0.11, 0.04, 0.22, m.skis, 0, 0.06, -1.0)
      tip.rotation.x = 0.4
      return partGroup(base, tip)
    },
    twin: (m) => {
      const g = partGroup(partBox(0.13, 0.045, 1.7, m.skis, 0, 0.02, 0), partBox(0.06, 0.05, 1.2, m.accent, 0, 0.03, 0))
      for (const end of [-1, 1]) {
        const tip = partBox(0.13, 0.04, 0.24, m.skis, 0, 0.07, end * 0.94)
        tip.rotation.x = -end * 0.45
        g.add(tip)
      }
      return g
    },
    powder: (m) => {
      const base = partBox(0.2, 0.05, 1.75, m.skis, 0, 0.02, 0)
      const tip = partBox(0.2, 0.045, 0.32, m.skis, 0, 0.09, -0.98)
      tip.rotation.x = 0.55
      return partGroup(base, tip)
    },
  },
  poles: {
    standard: (m) => {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.014, 1.18, 6), m.poles)
      shaft.position.y = -0.56
      const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.012, 8), m.gloves)
      basket.position.y = -1.04
      return partGroup(shaft, basket)
    },
    none: () => partGroup(),
  },
  // Race number plates on the chest and back. depth is the torso depth of the chosen top.
  bib: (n, colors, depth) => {
    const mat = new THREE.MeshBasicMaterial({ map: bibTexture(n, colors) })
    const g = partGroup()
    for (const side of [-1, 1]) {
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.19), mat)
      plate.position.set(0, 0.2, 0.02 + side * (depth / 2 + 0.004))
      plate.rotation.y = side < 0 ? Math.PI : 0
      g.add(plate)
    }
    return g
  },
  torsoDepth: { jacket: 0.36, suit: 0.32, vest: 0.36 },
}
