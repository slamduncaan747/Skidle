import { buildRig } from '../character/Rig.mjs'
import { newPoseMemory, riderPose } from '../character/Pose.mjs'

// Thin adapter between the race state and the character rig.
export function createRider(scene, loadout, ghost = false) {
  const rig = buildRig(loadout, { ghost })
  let memory = newPoseMemory()
  scene.add(rig.root)
  return {
    root: rig.root,
    dress: rig.dress,
    reset() {
      memory = newPoseMemory()
    },
    update(player, cues, phase, dt) {
      const pose = riderPose(player, cues, phase, memory, dt)
      rig.apply(pose)
      return pose
    },
  }
}
