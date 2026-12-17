import { MMDPhysics } from 'three/examples/jsm/animation/MMDPhysics.js'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import loader from 'three/examples/jsm/libs/ammo.wasm.js?url'
import binary from 'three/examples/jsm/libs/ammo.wasm.wasm?url'

// Keep Bullet in model coordinates, independent of camera, dock and pose scale.
export function clothing(mesh) {
  const proxy=clone(mesh)
  proxy.position.set(0,0,0)
  proxy.updateMatrixWorld(true)
  const {rigidBodies,constraints}=mesh.geometry.userData.MMD
  const bones=mesh.skeleton.bones
  const driven=new Set(rigidBodies.filter(r=>r.type && /辫|髮|裙|摆|袖|流苏/.test(bones[r.boneIndex]?.name)).map(r=>r.boneIndex))
  const dynamic=[...driven].map(i=>({i, base:bones[i].quaternion.clone()}))
  let world, active=false, pending=false, failed=false, elapsed=0
  function fallback(error) {
    console.warn('Physics unavailable',error.message)
    failed=true; world=null
  }
  async function init() {
    pending=true
    const script=document.createElement('script')
    await new Promise((resolve,reject)=>{
      script.onload=resolve;script.onerror=reject;script.src=loader;document.head.append(script)
    })
    window.Ammo=await window.Ammo({wasmBinary:await (await fetch(binary)).arrayBuffer()})
    world=new MMDPhysics(proxy,rigidBodies,constraints,{maxStepNum:3})
  }
  return {
    status(enabled){return !enabled?'骨骼模式':failed?'物理不可用 · 骨骼模式':world?'衣发物理已启用':'物理加载中'},
    restore(){for(const {i,base} of dynamic) bones[i].quaternion.copy(base)},
    step(dt,enabled,weight) {
      if (!enabled || failed) {active=false;return}
      if (!pending) init().catch(fallback)
      if (!world) return
      elapsed+=dt
      try {
        if(elapsed>=1/65) {
          for (const [i,bone] of proxy.skeleton.bones.entries()) {
            bone.position.copy(bones[i].position)
            if (!active || !driven.has(i)) bone.quaternion.copy(bones[i].quaternion)
          }
          proxy.updateMatrixWorld(true)
          if(!active || elapsed>0.2) world.reset()
          world.update(Math.min(0.045,elapsed)); elapsed=0;active=true
        }
        for(const {i} of dynamic) {
          const q=proxy.skeleton.bones[i].quaternion
          if(!Number.isFinite(q.lengthSq())) throw Error('Invalid joint')
          const r=bones[i].quaternion
          r.rotateTowards(q, Math.min(0.25, r.angleTo(q)*0.56)*weight)
        }
      } catch(e) {fallback(e)}
    }
  }
}
