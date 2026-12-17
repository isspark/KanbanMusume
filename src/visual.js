import * as T from 'three'
import { prefs } from './preferences.js'

export function stylize(mesh) {
  const strength={value:1}, exposure={value:1}, flash={value:0}
  for(const mat of mesh.material) {
    const kind=/面|眉|睫/.test(mat.name)?1:/发/.test(mat.name)?2:mat.name==='目'?3:0
    mat.customProgramCacheKey=()=>`pet${kind}`
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{strength,exposure,flash})
      shader.fragmentShader=`uniform float strength,exposure,flash;\n`+shader.fragmentShader.replace('#include <output_fragment>',`
        float edge=abs(dot(normalize(vViewPosition),normal));
        vec3 color=outgoingLight;
        color+=vec3(0.20,0.105,0.33)*pow(1.0-edge,2.7);
        color*=mix(0.46,1.0,smoothstep(0.06,0.16,edge));
        ${kind===1?'color=mix(color,diffuseColor.rgb,0.32);':''}
        ${kind===2?'color+=vec3(0.10,0.06,0.15)*pow(max(0.0,dot(normal,normalize(vec3(0.22,0.46,1.0)))),26.0);':''}
        outgoingLight=mix(outgoingLight,color,strength)*exposure;
        ${kind===3?'outgoingLight+=flash*vec3(0.12,0.02,0.36);':''}
        #include <output_fragment>`)
    }
  }
  const canvas=document.createElement('canvas')
  canvas.id='spark';document.querySelector('#scene').after(canvas)
  const c=canvas.getContext('2d'), p=new T.Vector3()
  const sample=document.createElement('canvas')
  sample.width=24;sample.height=32
  const meter=sample.getContext('2d',{willReadFrequently:true})
  const scene=document.querySelector('#scene')
  let point, until=0, sampled=-1, gain=1
  function measure() {
    // Only sample rendered character pixels; the Windows desktop is never captured.
    meter.clearRect(0,0,24,32)
    meter.drawImage(scene,0,0,24,32)
    const pixels=meter.getImageData(0,0,24,32).data
    let sum=0, count=0
    for(let i=0;i<pixels.length;i+=4) {
      if(pixels[i+3]<200)continue
      sum+=0.21*pixels[i]+0.72*pixels[i+1]+0.07*pixels[i+2];count++
    }
    if(count>12)gain=T.MathUtils.clamp(130*count/Math.max(1,sum),0.85,1.16)
  }
  return {
    burst(x,y){point={x,y};until=performance.now()+620},
    draw(time,b,camera) {
      const w=innerWidth,h=innerHeight
      if(canvas.width!==w || canvas.height!==h){canvas.width=w;canvas.height=h}
      c.clearRect(0,0,w,h)
      strength.value=prefs.toon?1:0
      const hour=new Date().getHours()
      if(prefs.autoLight && time-sampled>1){measure();sampled=time}
      const adjustment=prefs.autoLight?gain*(hour<6||hour>=22?0.82:1):1
      exposure.value+=(prefs.light/100*adjustment-exposure.value)*0.08
      flash.value=prefs.effects?Math.max(0,(until-performance.now())/620):0
      if(!prefs.effects)return
      const project=bone=>{
        bone.getWorldPosition(p).project(camera)
        return {x:w*(1+p.x)/2,y:h*(1-p.y)/2}
      }
      const hand=project(b['左手首'])
      const radius=9+3*Math.sin(time*3)+flash.value*14
      const glow=c.createRadialGradient(hand.x,hand.y,0,hand.x,hand.y,radius)
      glow.addColorStop(0,'rgba(246,226,255,0.55)');glow.addColorStop(1,'rgba(141,67,255,0)')
      c.fillStyle=glow;c.fillRect(hand.x-radius,hand.y-radius,radius*2,radius*2)
      for(let i=0;i<14;i++) {
        const phase=(i/14+time*0.16)%1
        c.fillStyle=`rgba(196,141,255,${0.72*Math.sin(phase*Math.PI)})`
        const x=hand.x+Math.sin(i*49+time)*w*phase*0.31, y=hand.y-h*phase*0.32
        c.fillRect(x,y,1.8,2.7)
      }
      if(point && flash.value>0) {
        c.save(); c.translate(point.x,point.y);c.shadowColor='#ad60ff';c.shadowBlur=6
        c.strokeStyle=`rgba(223,195,255,${flash.value})`; c.lineWidth=1.8
        for(let j=0;j<6;j++) {
          c.rotate(Math.PI/3); c.beginPath();c.moveTo(0,0)
          for(let i=1;i<6;i++) c.lineTo(i*(12-8*flash.value),Math.sin(i*8+j*4)*7)
          c.stroke()
        }
        c.restore()
      }
    }
  }
}
