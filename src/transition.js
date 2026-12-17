import {Vector3, Quaternion} from 'three'

// Crossfade only pose changes. Ordinary gestures continue on their own timeline.
export function transitions(rig, mesh){
  const entries=[rig,...mesh.skeleton.bones].map(node=>({node,p:new Vector3(),q:new Quaternion(),s:new Vector3()}))
  let previous='', start=-1, hold=false, initialized=false
  return (clip,t)=>{
    const key=clip?.[0]||''
    if(initialized && previous!==key && (hold||clip?.[3])) start=t
    previous=key;hold=clip?.[3]
    const remaining=Math.max(0,0.39-(t-start))
    const blend=remaining>0?Math.min(1,1-(remaining/(remaining+Math.min(0.065,t-(entries.time||0))))**3):1
    entries.time=t
    for(const {node,p,q,s} of entries){
      if(blend<1){node.position.lerp(p,1-blend);node.quaternion.slerp(q,1-blend);node.scale.lerp(s,1-blend)}
      p.copy(node.position);q.copy(node.quaternion);s.copy(node.scale)
    }
    initialized=true
  }
}
