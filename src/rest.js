import { Quaternion, Vector3 } from 'three'

// Limb directions are in the model's standing frame (+Z toward the viewer).
// Interpolate absolute segment orientations so a folded knee doesn't flip.
export function restPoses(b) {
  const q = new Quaternion(), inverse = new Quaternion(), dir = new Vector3()
  const limbs = ['左','右'].map((side, index) => {
    const s = index ? -1 : 1
    const hip = b[side+'足D'], knee = b[side+'ひざD'], foot = b[side+'足首D']
    const arm = b[side+'腕'], elbow = b[side+'ひじ'], hand = b[side+'手首']
    function aim(bone, child) {
      const axis = child.getWorldPosition(new Vector3()).sub(bone.getWorldPosition(new Vector3())).normalize()
      return (x,y,z,m) => {
        q.setFromUnitVectors(axis,dir.set(x*s,y,z).normalize())
        bone.quaternion.slerp(bone.parent.getWorldQuaternion(inverse).invert().multiply(q),m)
      }
    }
    return {s,hip,knee,foot,upper:aim(arm,elbow),lower:aim(elbow,hand),
      thigh:knee.position.clone().normalize(),shin:foot.position.clone().normalize()}
  })
  const absolute = new Quaternion(), shinQ = new Quaternion(), footQ = new Quaternion()
  return (name, t, mix, rig, barFraction) => {
    const cross = name==='盘腿坐', hug = name==='抱膝坐', kneel = name==='跪坐'
    const prone = name==='趴着休息', chin = name==='托腮发呆', seat = name==='任务栏晃腿'||name==='窗沿坐'
    const m = cross || hug || kneel || prone || chin || seat ? mix : 0
    const fold = prone ? 0 : m
    for (let i=0;i<15;i++) {
      const front = Math.min(i,15-i)
      const angle = hug ? 1.86 : cross ? 1.22 : 1.03
      const lift = front<5 ? -angle*(1-front*front/23) : 0.52
      b[`裙_0_${i}`].rotation.x += lift*fold*0.62
      b[`裙_1_${i}`].rotation.x += lift*fold*0.48
      b[`裙_2_${i}`].rotation.x = front>=5 ? 0.36*fold : -0.19*fold
      b[`裙_3_${i}`].rotation.x = front<=3 ? 0.48*fold : 0
    }
    for (const i of [1,2]) {
      b[`后摆_0_${i}`].rotation.x += 0.32*fold
      b[`后摆_1_${i}`].rotation.x += 0.06*fold
    }
    b['辫_9_1'].rotation.x = 0.32*fold
    b['辫_4_1'].rotation.x = 0.12*fold + (prone ? 0.63*m : 0)
    b['辫_4_1'].rotation.z = prone ? 0.26*m : 0
    if (!m) return
    const depth = cross ? 9.1 : hug ? 9.35 : kneel || chin ? 8.7 : seat ? 4.4 : 0
    // Delay sinking until the knees have started folding; reverse on rising.
    b['センター'].position.y -= depth*m*m
    b['上半身'].rotation.x += (hug ? 0.26 : chin ? 0.23 : prone ? -0.29 : 0.08)*m
    b['頭'].rotation.x += (prone ? -0.5 : hug ? 0.06 : -0.08)*m
    b['頭'].rotation.z += (chin ? 0.24 : prone ? -0.18 : 0.035*Math.sin(t))*m
    b['頭'].rotation.y += (prone ? 0.61 : chin ? 0.14*Math.sin(t*0.76) : -0.16)*m
    // Solve arm aims before rotating the display group.
    rig.updateMatrixWorld(true)
    for (const {s,hip,knee,foot,upper,lower,thigh,shin} of limbs) {
      const swing = s*Math.sin(t*3.4)*0.55
      let a, c, toe = 0
      if (cross) {
        a=[0.58,-0.07,0.84]; c=[-1,s>0 ? -0.05 : -0.18,s>0 ? 0.23 : -0.17]; toe=0.72
        upper(0.26,-1,0.26,m); lower(0.28,-0.59,1,m)
      } else if (hug) {
        a=[-0.04,0.89,0.65]; c=[0.03,-1,0.03]
        upper(0.3,-0.33,1,m); lower(-1,-0.13*s,0.48,m)
      } else if (prone) {
        a=[0.05,-1,0]; c=[0.02,-0.72,-0.67+swing]; toe=0.73
        upper(0.28,-0.3,1,m); lower(-0.52,1,-0.1,m)
      } else if (seat) {
        a=[0,0.09,1]; c=[0.03,-1,0.58+swing]; toe=0.24+swing*0.4
        upper(0.17,-1,0.12,m); lower(-0.28,-0.66,1,m)
      } else {
        a=[-0.04,-0.31,1]; c=[0.09,-0.13,-1]; toe=1.12
        if (chin && s===1) { upper(0.18,-1.32,1,m); lower(-0.39,1,0.12,m) }
        else { upper(0.13,-1,0.16,m); lower(-0.46,-0.55,1,m) }
      }
      absolute.copy(hip.quaternion).multiply(knee.quaternion)
      footQ.copy(absolute).multiply(foot.quaternion)
      hip.quaternion.slerp(q.setFromUnitVectors(thigh,dir.set(a[0]*s,a[1],a[2]).normalize()),m)
      shinQ.copy(absolute).slerp(q.setFromUnitVectors(shin,dir.set(c[0]*s,c[1],c[2]).normalize()),m)
      knee.quaternion.copy(hip.quaternion).invert().multiply(shinQ)
      footQ.slerp(q.setFromAxisAngle(dir.set(1,0,0),toe),m)
      if (cross) footQ.multiply(q.setFromAxisAngle(dir.set(0,0,1),-s*1.2*m))
      foot.quaternion.copy(shinQ).invert().multiply(footQ)
      if (hug) b[(s===1?'左':'右')+'手首'].rotation.y += s*0.85*m
    }
    const yaw = cross ? 0.28 : hug ? 0.58 : prone ? -1.12 : seat ? 0.56 : 0.46
    rig.rotation.set(0,yaw*m,prone ? 1.57*m : 0,'ZYX')
    rig.position.x = (hug ? -0.45 : seat ? -0.8 : 0)*m
    if (prone) {
      rig.position.y = -6.3*m
      rig.scale.setScalar(1-0.36*m-0.08*Math.sin(Math.PI*m))
    } else if (seat && name!=='窗沿坐') {
      const scale = Math.max(0.5, Math.min(1,barFraction*3.22))
      rig.scale.setScalar(1-(1-scale)*m)
      rig.position.y = (-11.85 + 4.2*scale + Math.max(7.45*scale,barFraction*24))*m*m
    }
  }
}
