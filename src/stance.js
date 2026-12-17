import { Vector3, Quaternion } from 'three'
import { restPoses } from './rest.js'

// Hip shift, knee compression, depth, yaw, pelvic tilt, left/right foot lift.
const steps = {
  '挥手问好': t => [0.52 + 0.08*Math.sin(5*t), 0.14, 0, -0.12, 0.055],
  '俏皮眨眼': () => [-0.64, 0.18, 0.08, 0.14, -0.06, 0.75],
  '优雅谢幕': () => [0, 0.43, -0.83, 0, 0],
  '轻快律动': t => {
    const beat = Math.sin(5*t - 0.22)
    return [0.76*beat, 0.16 + 0.28*(1-beat*beat), 0, -0.12*Math.cos(5*t), 0.07*beat,
      0.68*Math.max(0,-beat)**2, 0.68*Math.max(0,beat)**2]
  },
  '舒展双臂': t => [0.34*Math.sin(2*t), 0.11, 0.26, 0, 0.04*Math.sin(2*t)],
  '威严巡视': t => [0.43*Math.sin(1.31*t), 0.13, 0, 0.18*Math.sin(1.31*t), 0.025],
  '困倦打盹': t => [-0.36, 0.22 - 0.13*Math.cos(3*t-0.35), -0.29, 0, -0.044],
  '惊喜欢呼': t => [0.17*Math.sin(5*t), 0.27 - 0.21*Math.sin(10*t), -0.09, 0, 0]
}

export function createStance(bones) {
  const rest = restPoses(bones)
  const center = bones['センター'], pelvis = bones['下半身']
  const origin = center.position.clone()
  const legs = ['左','右'].map((side, i) => {
    const hip = bones[side+'足D'], knee = bones[side+'ひざD'], ankle = bones[side+'足首D']
    const thigh = knee.position.clone(), shin = ankle.position.clone()
    const a = thigh.length(), b = shin.length()
    const plant = hip.position.clone().add(thigh).add(shin)
    const forward = new Vector3(i ? -0.04 : 0.04, 0, 1)
    const target = new Vector3(), bend = new Vector3(), upper = new Vector3(), lower = new Vector3()
    const inverse = new Quaternion()
    thigh.normalize(); shin.normalize()
    return (shift, lift) => {
      // Solve in pelvis space, keeping the support ankle at its rest point.
      inverse.copy(pelvis.quaternion).invert()
      target.copy(plant).sub(shift)
      target.y += lift
      target.x += (i ? -1 : 1)*lift*0.65
      target.z -= lift*0.85
      target.applyQuaternion(inverse).sub(hip.position)
      const d = Math.min(a+b-0.00001, target.length())
      target.normalize()
      const along = (a*a - b*b + d*d)/(2*d)
      bend.copy(forward).addScaledVector(target,-forward.dot(target)).normalize()
      upper.copy(target).multiplyScalar(along).addScaledVector(bend,Math.sqrt(Math.max(0,a*a-along*along)))
      lower.copy(target).multiplyScalar(d).sub(upper)
      hip.quaternion.setFromUnitVectors(thigh, upper.normalize())
      knee.quaternion.copy(hip.quaternion).invert().multiply(ankle.quaternion.setFromUnitVectors(shin,lower.normalize()))
      ankle.quaternion.invert().multiply(inverse)
      ankle.rotateX(0.36*lift)
    }
  })
  const shift = new Vector3()
  return (time, bow, tilt, clip, rig, model, barFraction) => {
    const [name, t, mix] = clip || [null, 0, 0]
    const [x, dip, z, yaw, roll, left=0, right=0] = steps[name]?.(t) || [0,0,0,0,0]
    const sway = Math.sin(time*0.83)*(1-mix)
    const deep = name === '深蹲' ? mix : 0
    const squat = deep + (name === '半蹲' ? mix : 0)
    const sleep = name === '蜷身小睡' ? mix : 0
    const lie = sleep + (name === '侧卧' ? mix : 0)
    const bend = 0.76*squat + 0.52*deep + 0.32*lie + 0.36*sleep
    shift.set(x*mix + 0.16*sway - 0.21*tilt, -0.04 - dip*mix - 0.15*bow, z*mix - 0.32*bow)
    shift.y -= 2.55*squat + 4.48*deep + 0.85*lie + 3.6*sleep
    shift.z -= 1.92*squat + 0.73*deep + 1.1*lie + 0.7*sleep
    center.position.copy(origin).add(shift)
    pelvis.rotation.set(0, yaw*mix, roll*mix + 0.014*sway)
    bones['上半身'].rotation.y += yaw*mix*0.45
    legs[0](shift,left*mix)
    legs[1](shift,right*mix)
    rig.rotation.set(0, 0.65*squat + 0.22*deep - 0.34*lie - 0.48*sleep, Math.PI/2*lie, 'ZYX')
    rig.scale.setScalar(1-0.32*lie - 0.11*Math.sin(Math.PI*lie) - 0.06*deep)
    rig.position.set(-0.52*squat - 0.85*lie, -7.48*lie + 1.36*sleep, 0)
    bones['上半身'].rotation.x += 0.37*squat + 0.08*deep + 0.22*lie + 0.19*sleep
    bones['頭'].rotation.x -= 0.35*squat - 0.08*sleep
    bones['頭'].rotation.y -= 0.39*squat
    bones['頭'].rotation.y += 0.28*lie
    bones['首'].rotation.z -= 0.14*lie
    if (sleep) model.morphTargetInfluences[model.morphTargetDictionary['まばたき']] = sleep
    for (const side of ['左','右']) {
      const s = side === '左' ? 1 : -1
      bones[side+'腕'].rotation.z += s*(0.13*squat + (s===1 ? -0.18 : 0.17)*lie)
      bones[side+'腕'].rotation.x -= 0.32*squat + 0.18*deep + 0.41*lie
      bones[side+'ひじ'].rotation.y -= s*(0.45*squat + 0.34*deep + 0.68*lie)
    }
    bones['右ひじ'].rotation.z -= 1.35*lie
    bones['左ひじ'].rotation.z -= 0.64*lie
    // Draping the front panels over the thighs and folding the train behind the heels.
    for (let i=0;i<15;i++) {
      const front = Math.max(0, 1 - Math.min(i,15-i)**2/20)
      bones[`裙_0_${i}`].rotation.x = -front*bend*0.65
      bones[`裙_1_${i}`].rotation.x = -front*bend*0.49
    }
    for (const i of [1,2]) {
      bones[`后摆_0_${i}`].rotation.x = 0.37*squat + 0.58*deep
      bones[`后摆_1_${i}`].rotation.x = 0.28*squat + 0.34*deep
    }
    bones['辫_1_1'].rotation.x = 0.22*deep - 0.28*bones['上半身'].rotation.x + 0.025*Math.sin(time*1.65-0.7)
    rest(name,t,mix,rig,barFraction)
  }
}
