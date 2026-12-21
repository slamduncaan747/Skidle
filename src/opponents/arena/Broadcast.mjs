// TV-style cameras and an automatic director that cuts between them, so a
// race can be screen-recorded without anyone at the controls.
//
// Shots: chase (the game's own view), trackside (a fixed camera the racer
// sweeps past), front (tracking ahead, looking back uphill), heli (high and
// wide) and finish (at the line, looking up the last pitch).
export const SHOT_KINDS = ['chase', 'trackside', 'front', 'heli', 'finish']

export function createBroadcast(camera, course) {
  const h = course.getTerrainHeight
  // Daily tracks bend: frame everything around the piste's own centre line.
  const mid = (d) => course.center?.(d) ?? 0
  const half = (d) => (course.halfAt ? course.halfAt(course.lanes[0], d) : 13)
  const pos = new THREE.Vector3(),
    look = new THREE.Vector3(),
    wantPos = new THREE.Vector3(),
    wantLook = new THREE.Vector3()
  const shot = { kind: 'chase', focus: 0, age: 0, length: 6, fixed: null, cut: true }
  let auto = true
  let finishShown = false

  function cut(kind, focus, length = 6) {
    Object.assign(shot, { kind, focus, age: 0, length, fixed: null, cut: true })
  }

  // Racers sorted: finished by time first, then by distance down the hill.
  function order(racers) {
    return racers
      .map((r, i) => ({ r, i, d: -r.player.z }))
      .sort((a, b) =>
        a.r.run.done && b.r.run.done
          ? a.r.run.total - b.r.run.total
          : a.r.run.done
            ? -1
            : b.r.run.done
              ? 1
              : b.d - a.d,
      )
  }

  // The director: pick who to watch and from where.
  function direct(racers, rand, humanIndex) {
    const live = order(racers).filter((o) => !o.r.run.done && o.r.started)
    if (!live.length) {
      if (shot.kind !== 'finish' && shot.kind !== 'heli') cut('finish', order(racers)[0]?.i ?? 0, 999)
      return
    }
    const leader = live[0]
    if (!finishShown && leader.d > course.length - 115) {
      finishShown = true
      cut('finish', leader.i, 10)
      return
    }
    if (shot.age < shot.length && !racers[shot.focus].run.done) return
    if (humanIndex >= 0 && !racers[humanIndex].run.done && rand() < 0.6) {
      cut(rand() < 0.7 ? 'chase' : 'trackside', humanIndex, 5 + rand() * 3)
      return
    }
    // Battles make the best television: two racers within a few metres.
    let battle = null
    for (let k = 1; k < live.length; k++)
      if (live[k - 1].d - live[k].d < 7 && (!battle || rand() < 0.5)) battle = live[k]
    const r = rand()
    const focus = battle && r < 0.45 ? battle.i : r < 0.8 ? leader.i : live[Math.floor(rand() * live.length)].i
    const k = rand()
    const kind = k < 0.32 ? 'chase' : k < 0.62 ? 'trackside' : k < 0.8 ? 'front' : 'heli'
    cut(kind, focus, 4 + rand() * 4)
  }

  function frame(racers, dt) {
    shot.age += dt
    const p = racers[shot.focus].player
    const d = -p.z
    let fov = 58
    switch (shot.kind) {
      case 'chase': {
        const y = h(p.x, p.z)
        wantPos.set(p.x, Math.max(y + 5.6, h(p.x, p.z + 9) + 1.2), p.z + 9)
        wantLook.set(p.x, y + 0.6, p.z - 10)
        break
      }
      case 'trackside': {
        if (!shot.fixed) {
          const ahead = 30 + Math.min(30, p.speed)
          const at = d + ahead
          const side = p.x > mid(at) ? -1 : 1
          const x = mid(at) + side * (half(at) + 1 + Math.random() * 4)
          shot.fixed = [x, h(x, -at) + 2.2 + Math.random() * 2, -at]
        }
        wantPos.set(...shot.fixed)
        wantLook.set(p.x, p.y + 1, p.z - 2)
        const dist = wantPos.distanceTo(wantLook)
        fov = Math.max(20, Math.min(55, dist * 1.25))
        if (-shot.fixed[2] < d - 18) {
          // Racer gone by: the director moves on; a fixed camera leapfrogs ahead.
          if (auto) shot.age = shot.length
          else shot.fixed = null
        }
        break
      }
      case 'front': {
        const ahead = 9 + p.speed * 0.12
        const x = mid(d + ahead) + (p.x - mid(d)) * 0.85
        wantPos.set(x, h(x, p.z - ahead) + 2.2, p.z - ahead)
        wantLook.set(p.x, p.y + 1, p.z)
        fov = 50
        break
      }
      case 'heli': {
        wantPos.set(p.x + 9, h(p.x, p.z) + 15, p.z + 17)
        const c = mid(d + 14)
        wantLook.set(c + (p.x - c) * 0.5, h(c, p.z - 14), p.z - 14)
        fov = 50
        break
      }
      case 'finish': {
        const L = course.length
        // Trackside just above the line, looking back up the last pitch.
        const x = mid(L - 4) + half(L - 4) + 1
        wantPos.set(x, h(x, -(L - 4)) + 2.4, -(L - 4))
        wantLook.set(mid(L - 42) - 1, h(mid(L - 42), -(L - 42)) + 1.2, -(L - 42))
        fov = 46
        break
      }
    }
    // Hard cuts snap; otherwise follow smoothly like a camera operator.
    const k = shot.cut ? 1 : 1 - Math.exp(-dt * (shot.kind === 'chase' ? 7 : 4))
    pos.lerp(wantPos, k)
    // Moving shots ride rigidly along the course, as the game's chase camera does,
    // and only ease sideways and vertically.
    if (shot.kind !== 'trackside' && shot.kind !== 'finish') pos.z = wantPos.z
    look.lerp(wantLook, shot.cut ? 1 : 1 - Math.exp(-dt * 9))
    shot.cut = false
    camera.position.copy(pos)
    camera.lookAt(look)
    const portrait = camera.aspect < 0.9
    camera.fov = portrait ? Math.min(75, fov * 1.2) : fov
    camera.updateProjectionMatrix()
    // Distance range of snow to draw: the lower of camera and target, minus a margin.
    return Math.min(-pos.z, -look.z) - 30
  }

  return {
    shot,
    order,
    frame,
    direct,
    cut,
    get auto() {
      return auto
    },
    set auto(v) {
      auto = v
    },
    reset() {
      finishShown = false
      cut('chase', shot.focus, 5)
    },
  }
}
