import * as THREE from 'three'
import { MMDLoader } from 'three/examples/jsm/loaders/MMDLoader.js'
import './style.css'
import lines from './lines.json'
import { motionPlayer } from './motions.js'
import { createStance } from './stance.js'
import { clothing } from './physics.js'
import { stylize } from './visual.js'
import { transitions } from './transition.js'
import { companion, routine, timeOfDay } from './life.js'
import { prefs, modes } from './preferences.js'

const api=window.desktopPet
const life=companion()
let env={x:innerWidth/2,y:0,idle:0,walk:0,mode:'固定',jump:0}
let physics, visuals, blend, previousTime=0, mood='平静', stage='', lastLook=0, lastSummary=-1
let appearance
function appear(show){
  appearance?.cancel()
  if(!prefs.effects || matchMedia('(prefers-reduced-motion: reduce)').matches)return
  appearance=app.animate([
    {opacity:0,filter:'drop-shadow(0 0 14px #aa73ff)',transform:'translateY(8px)'},
    {opacity:1,filter:'drop-shadow(0 0 9px #9761ff)',offset:0.6},
    {opacity:1,filter:'drop-shadow(0 0 0 transparent)',transform:'translateY(0)'}
  ],{duration:320,direction:show?'normal':'reverse',fill:'forwards'})
}
let lean=0, lift=0, landed=-5, rotation, holdStart=0, lastDrag, shaking=0, autowake=0
let activityAt=performance.now()
let eyeX=0, eyeY=0, neckX=0, neckY=0, shoulder=0, stroke=0, hoverX=0, hoverTime=0
const clamp=(v,min=-1,max=1)=>Math.max(min,Math.min(max,v))
const damp=THREE.MathUtils.damp
api?.onEnvironment(value=>{
  if(env.x!==value.x||env.y!==value.y)lastLook=performance.now()
  value.idle=Math.min(value.idle,Math.floor((performance.now()-activityAt)/1000))
  env=value
})
function fixed(){
  activityAt=performance.now();env.idle=0;autowake=0
  api?.travel('固定')
  if(motions.source==='desktop') motions.play('','desktop')
  env.mode='固定';env.walk=0;env.posture='';stage=''
}

const app = document.querySelector('#app')
app.innerHTML = `
  <div id="shadow"></div><canvas id="scene"></canvas>
  <audio id="voice"></audio>
  <div id="caption" role="status" hidden></div>
  <div id="status">正在加载模型…</div>
  <dialog id="motions" aria-label="动作选择">
    <section>
    <header>雷电将军 <button id="settings">陪伴设置</button><button id="dismiss" aria-label="关闭">×</button></header>
    <div id="controls">
    <div id="sizing">
      <button id="smaller" title="缩小">−</button>
      <button id="scale" title="恢复默认大小">100%</button>
      <button id="larger" title="放大">＋</button>
    </div>
    <button id="sound"></button>
    <button id="center">居中</button>
    <button id="pass">点击穿透</button>
    <button id="close">隐藏</button>
  </div>
      <small>保持姿势</small><div class="poses"></div>
      <small>单次动作</small><div class="clips"></div>
      <div class="playback"><button id="random">随机一个</button><button id="stop">回到待机</button></div>
      <label><input id="auto" type="checkbox"> 待机时随机播放</label>
    </section>
  </dialog>
`

const canvas = document.querySelector('#scene')
const menu = document.querySelector('#motions')
const motions = motionPlayer(menu, canvas, fixed)
document.querySelector('#settings').onclick = () => {menu.close();api.settings()}
menu.addEventListener('toggle',()=>api?.suspend(menu.open))
document.querySelector('#dismiss').onclick = () => menu.close()
let scale = Number(localStorage.getItem('scale')) || 100
async function setScale(value) {
  scale = value
  const actual = await window.desktopPet.resize(value)
  if (value !== scale) return
  scale = actual
  localStorage.setItem('scale', String(scale))
  document.querySelector('#scale').textContent = `${scale}%`
}
document.querySelector('#smaller').onclick = () => setScale(scale - 10)
document.querySelector('#larger').onclick = () => setScale(scale + 10)
document.querySelector('#scale').onclick = () => setScale(100)
canvas.addEventListener('wheel', event => {
  event.preventDefault()
  if (!pressed && !event.buttons && event.deltaY) setScale(scale - 10 * Math.sign(event.deltaY))
}, {passive: false})
if (window.desktopPet) setScale(scale)
const status = document.querySelector('#status')
function fail(message) {
  status.hidden = false
  status.classList.add('error')
  status.textContent = message
}
window.addEventListener('error', e => fail(e.message))
canvas.addEventListener('webglcontextlost', () => fail('显卡渲染中断，请重启看板娘'))
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true })
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
renderer.setClearColor(0x000000, 0)
renderer.outputColorSpace = THREE.SRGBColorSpace

const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 2000)
camera.position.set(0, 11, 36)
camera.lookAt(0, 10, 0)
scene.add(new THREE.AmbientLight(0xffffff, 0.78))
const key = new THREE.DirectionalLight(0xffffff, 0.26)
key.position.set(10, 20, 20)
scene.add(key)

let model
let bones
let stance
const manager = new THREE.LoadingManager(() => {
  if (!model || status.classList.contains('error')) return
  status.hidden = true
  appear(true)
  requestAnimationFrame(() => requestAnimationFrame(() => window.desktopPet?.ready()))
})
manager.onError = url => fail(`资源加载失败：${decodeURI(url).split('/').pop()}`)
const loader = new MMDLoader(manager)
let size
const modelUrl = new URL('./models/raiden/raiden.pmx', document.baseURI).href
loader.load(modelUrl, (loaded) => {
  model = loaded
  bones = Object.fromEntries(model.skeleton.bones.map(b => [b.name, b]))
  physics=clothing(model)
  visuals=stylize(model)
  blend=transitions(rig,model)
  stance = createStance(bones)
  for (const [side, sign] of [['左', 1], ['右', -1]]) {
    // The little finger curls furthest into the palm in a relaxed hand.
    const fingers = ['人指', '中指', '薬指', '小指']
    fingers.forEach((finger, i) => {
      const base = bones[side + finger + '１']
      base.rotation.z = -sign * [0.11, 0.16, 0.21, 0.24][i]
      base.rotation.y = sign * (i - 1.5) * 0.022
      bones[side + finger + '２'].rotation.z = -sign * [0.19, 0.26, 0.34, 0.39][i]
      bones[side + finger + '３'].rotation.z = -sign * (0.08 + i * 0.025)
    })
    bones[side + '親指０'].rotation.set(0.06, sign * 0.28, sign * 0.09)
    bones[side + '親指１'].rotation.z = -sign * 0.12
    bones[side + '親指２'].rotation.z = -sign * 0.16
  }
  for (const material of model.material) {
    material.emissive.set(0)
    if (material.map) {
      material.map.colorSpace = THREE.SRGBColorSpace
      material.color.set(0xffffff)
    }
  }
  const bounds = new THREE.Box3().setFromBufferAttribute(model.geometry.attributes.position)
  size = bounds.getSize(new THREE.Vector3())
  bounds.getCenter(model.position).negate()
  resize()
  scene.add(rig)
  rig.add(model)
}, (event) => {
  if (event.total) document.querySelector('#status').textContent = `正在加载模型 ${Math.round(event.loaded / event.total * 100)}%`
}, (error) => {
  console.error(error)
  fail(`模型加载失败：${error.message || 'raiden.pmx'}`)
})

function resize() {
  const width = window.innerWidth
  const height = window.innerHeight
  camera.aspect = width / height
  if (size) {
    const span = Math.max(size.y, size.x / camera.aspect)
    camera.position.set(0, 0, size.z / 2 + span * 0.55 / Math.tan(camera.fov * Math.PI / 360))
    camera.lookAt(0, 0, 0)
  }
  camera.updateProjectionMatrix()
  renderer.setSize(width, height, false)
}
window.addEventListener('resize', resize)
resize()

const voice = document.querySelector('#voice')
const sound = document.querySelector('#sound')
const caption = document.querySelector('#caption')
function setMuted(muted) {
  voice.muted = muted
  sound.textContent = muted ? '开启语音' : '静音'
  localStorage.setItem('muted', String(muted))
}
setMuted(localStorage.getItem('muted') === 'true')
sound.onclick = () => setMuted(!voice.muted)
voice.volume=prefs.volume/100
function save(){localStorage.setItem('preferences',JSON.stringify(prefs))}
function report(){
  api?.summary({...prefs,scale,muted:voice.muted,auto:document.querySelector('#auto').checked,
    mode:env.mode,hint:env.hint,pose:motions.name,poses:motions.poses,clips:motions.clips,mood,
    physicsStatus:physics?.status(prefs.physics)})
}
api?.onCommand((key,value)=>{
  if(key==='exit-effect'||key==='enter-effect')return appear(key==='enter-effect')
  if(key==='mode' && modes.includes(value)) {
    motions.play('回到待机','desktop');stage='';api.travel(value)
  } else if(key==='pose') motions.play(value)
  else if(key==='auto') {const el=document.querySelector('#auto');el.checked=value;el.onchange()}
  else if(key==='scale') setScale(value)
  else if(key==='muted') setMuted(value)
  else if(key==='util') {
    if(value==='显示并居中'){fixed();api.setIgnoreMouseEvents(false);api.centerWindow()}
    else if(value==='隐藏角色') api.hide()
    else api.setIgnoreMouseEvents(true)
  } else if(Object.hasOwn(prefs,key)) {
    prefs[key]=key==='yaw' && typeof value==='string'?({'正面':0,'侧面':90,'背面':180})[value]:value
    voice.volume=prefs.volume/100;save()
  }
  report()
})
report()

const ray = new THREE.Raycaster()
const nextLine = { head: 0, body: 0 }
let action, started = -10, nextBlink = 2, captionTimer
function partAt(event) {
  if(!model)return
  ray.setFromCamera({x: 2 * event.clientX / innerWidth - 1, y: 1 - 2 * event.clientY / innerHeight}, camera)
  const hit = ray.intersectObject(model, false)[0]
  if (!hit) return
  const material=model.material[hit.face.materialIndex]?.name||''
  const skin=model.geometry.attributes.skinIndex
  const joint=model.skeleton.bones[skin.getX(hit.face.a)]?.name||''
  if(/发饰/.test(material))return '头饰'
  if(/辫/.test(joint))return '辫'
  if(/袖/.test(material))return '袖'
  if(/手首|指/.test(joint))return '手'
  if(/足首|つま先/.test(joint))return '脚'
  if(/面|白目|睫|眉|口舌|齒|^目/.test(material))return '脸'
  return rig.worldToLocal(hit.point).y>rig.worldToLocal(bones['首'].getWorldPosition(new THREE.Vector3())).y?'头':'身体'
}
function interact(event) {
  let part=partAt(event)
  if(!part)return
  activityAt=performance.now();env.idle=0
  if(performance.now()-holdStart>650)part='长按'
  life.touch(part,clock.elapsedTime)
  visuals.burst(event.clientX,event.clientY)
  if(clock.elapsedTime-started<0.5)return
  motions.interrupt()
  if(part==='手'&&!motions.manual)motions.play('挥手问好','touch')
  action = ['头','脸','头饰','辫'].includes(part)?'head':'body'
  started = clock.elapsedTime
  const i = nextLine[action]++ % lines[action].length
  caption.textContent = lines[action][i]
  caption.hidden = false
  clearTimeout(captionTimer)
  captionTimer = setTimeout(() => { caption.hidden = true }, 4600)
  voice.src = `./voice/${action}${i}.wav`
  voice.play().catch(err => { if (err.name !== 'AbortError') caption.textContent += '（语音播放失败）' })
}

const rig = new THREE.Group()
let docked = false, barHeight = 48
window.desktopPet?.onBarHeight(value => { barHeight = value })
let lastHour=-1,walk=0,step=0
function autonomous(t) {
  if(menu.open||pressed||document.hidden||motions.manual)return
  const hour=new Date().getHours()
  const next=env.mode!=='固定'?env.posture||'':prefs.idle?routine(env.idle,hour):''
  if(next!==stage){
    const wasResting=motions.source==='routine' && motions.poses.includes(motions.name)
    stage=next
    if(env.mode!=='固定') motions.play(next==='探头'?'':next,'desktop')
    else if(next==='环顾')motions.play('威严巡视','routine')
    else if(next==='整理')life.touch('头饰',t)
    else if(next)motions.play(next,'routine')
    else if(wasResting){motions.play('','routine');autowake=t+2.7}
    else if(motions.source==='desktop')motions.play('','desktop')
  }
  if(autowake && t>=autowake){autowake=0;if(!stage && prefs.idle && env.mode==='固定' && t-started>3) motions.play('舒展双臂','routine')}
  if(prefs.idle && t>5 && lastHour!==hour && t-started>5 && !stage && env.mode==='固定'){
    lastHour=hour; caption.textContent=timeOfDay(hour);caption.hidden=false
    clearTimeout(captionTimer);captionTimer=setTimeout(()=>caption.hidden=true,3700)
  }
}
const headPoint=new THREE.Vector3()
function movement(t,dt,clip) {
  const sleep=['蜷身小睡','困倦打盹'].includes(clip?.[0])
  const elapsed=t-landed
  const bounce=elapsed<0.52?Math.sin(elapsed*6.04)**2:0
  const gaze=prefs.gaze && !sleep && !menu.open && !dragging && performance.now()-lastLook<3500 && Math.sin(t*0.78)<0.98
  bones['頭'].getWorldPosition(headPoint).project(camera)
  const dx=clamp(2*env.x/innerWidth-1-headPoint.x),dy=clamp(2*env.y/innerHeight-1+headPoint.y)
  eyeX=damp(eyeX,gaze?dx:0,12,dt);eyeY=damp(eyeY,gaze?dy:0,12,dt)
  neckX=damp(neckX,eyeX,4,dt);neckY=damp(neckY,eyeY,4,dt);shoulder=damp(shoulder,neckX,2,dt)
  for(const side of ['左','右'])bones[side+'目'].rotation.set(eyeY*.08,eyeX*.14,0)
  const range=clip?.[3]?0.38:1
  bones['頭'].rotation.y+=neckX*.26*range;bones['頭'].rotation.x+=neckY*.13*range
  bones['上半身'].rotation.y+=shoulder*.085*range
  mood=life.update(bones,model,t,dt,env,prefs.emotion,sleep)
  walk=damp(walk,pressed?0:clamp(env.walk),7,dt)
  lift=damp(lift,dragging&&prefs.drag?1:0,14,dt)
  lean=damp(lean,0,6,dt)
  step+=dt*(Math.abs(env.walk)>1.5?12:7)
  rig.position.y+=lift*.74+env.jump*.52+Math.abs(walk)*.16*Math.abs(Math.sin(step))
  rig.rotation.z+=lean*lift*.18+(stage==='探头'?.18:0)
  rig.rotation.y+=walk*1.1
  if(!clip?.[3]) {
    for(const side of ['左','右']){
      const s=side==='左'?1:-1, phase=Math.sin(step)*s*walk
      bones[side+'足D'].rotation.x+=phase*.43-lift*(.28+.12*s*Math.cos(t*7))-.18*bounce
      bones[side+'ひざD'].rotation.x+=Math.max(0,phase)*.59+.51*lift+.35*bounce
      bones[side+'腕'].rotation.x-=phase*.26
      bones[side+'腕'].rotation.z+=s*(lift*.31+Math.max(0,Math.sin((elapsed-.45)*3))*(elapsed<1.5?.12:0))
    }
    bones['センター'].position.y-=bounce*.19
    bones['上半身'].rotation.x+=bounce*.14
  }
  if(env.mode==='窗口探头' && env.posture) {
    bones['上半身'].rotation.z+=0.18
    bones['頭'].rotation.z+=0.12
    bones['左腕'].rotation.z+=0.56
    bones['左ひじ'].rotation.z+=0.44
  }
}
function viewpoint(clip){
  const zoom=clip?.[3]?1:({'全身':1,'半身':1.62,'头像':2.6})[prefs.framing]
  const y=zoom===1?0:zoom>2?7.2:4.5
  const distance=size.z/2+Math.max(size.y,size.x/camera.aspect)*0.55/Math.tan(camera.fov*Math.PI/360)
  camera.position.setFromSphericalCoords(distance/zoom,Math.PI/2-prefs.pitch*Math.PI/180,prefs.yaw*Math.PI/180)
  camera.position.y+=y;camera.lookAt(0,y,0);camera.updateMatrixWorld()
  document.querySelector('#shadow').hidden=!prefs.shadow||zoom!==1||lift>.2||!!clip?.[3]
}
function pose(t) {
  const dt=Math.min(0.08,t-previousTime);previousTime=t
  physics.restore()
  autonomous(t)
  if (t > nextBlink + 0.2) nextBlink = t + 2.3 + Math.random() * 3
  const blink = Math.max(0, 1 - Math.abs(t - nextBlink) * 9)
  const age = t - started
  const gesture = Math.sin(Math.PI * Math.min(1, age / 1.6)) ** 2
  const tilt = action === 'head' ? gesture : 0
  const bow = action === 'body' ? gesture : 0
  const breath = Math.sin(t * 1.65)
  bones['上半身'].rotation.set(0.016 * breath + 0.17 * bow, 0.035 * Math.sin(t * 0.76), 0.015 * Math.sin(t))
  const follow = Math.sin(t * 1.65 - 0.55)
  bones['首'].rotation.set(0.05 * bow, 0.027 * Math.sin(t * 0.65), 0.07 * tilt)
  bones['頭'].rotation.set(0.10 * bow - follow * 0.014, 0.04 * Math.sin(t * 0.65 - 0.2), 0.13 * tilt - 0.012 * Math.sin(t))
  bones['左腕'].rotation.set(0.12, 0.05, -0.53 + breath * 0.011)
  bones['右腕'].rotation.set(0.12, -0.04, 0.48 - breath * 0.009)
  bones['左ひじ'].rotation.set(-0.25, -0.33 - 0.02 * follow, -0.30)
  bones['右ひじ'].rotation.set(-0.39, 0.58 + bow * 0.12, 0.46 + follow * 0.015)
  bones['左手首'].rotation.set(0.13, 0.04, 0.08 + 0.015 * follow)
  bones['右手首'].rotation.set(0.22, 0.09, -0.12 - 0.018 * follow)
  const morph = model.morphTargetDictionary
  const weights = model.morphTargetInfluences
  weights[morph['まばたき']] = blink
  weights[morph['口角上げ']] = 0.18 + gesture * 0.6
  weights[morph['あ']] = voice.paused ? 0 : 0.32 * Math.sin(voice.currentTime * 14) ** 2
  const clip = motions.update(bones, model, pressed || !voice.paused || age < 4 || env.mode!=='固定' || env.idle>=180&&prefs.idle)
  const dock = clip?.[0] === '任务栏晃腿'
  if (docked !== dock) {
    docked = dock
    window.desktopPet?.dock(docked)
  }
  stance(t, bow, tilt, clip, rig, model, barHeight / innerHeight)
  viewpoint(clip)
  movement(t,dt,clip)
  caption.classList.toggle('above', rig.rotation.z > 0.6 || docked)
  // Counter the elbow's upward rotation across the three hanging sleeve seams.
  const lift = Math.max(0, -bones['右腕'].rotation.z - bones['右ひじ'].rotation.z)
  for (let seam = 0; seam < 3; seam++) {
    bones[`右袖_0_${seam}`].rotation.z = lift * 0.64
    bones[`右袖_1_${seam}`].rotation.z = lift * 0.29
  }
  blend(clip,t)
  physics.step(dt,prefs.physics,clip?.[3]?0.12:0.86)
  if(t-lastSummary>0.35){report();lastSummary=t}
}

let dragging = false, pressed = false
let lastX = 0
let lastY = 0
canvas.addEventListener('pointerdown', (event) => {
  if(event.button===2){canvas.rotated=false;rotation=[event.screenX,event.screenY,prefs.yaw,prefs.pitch];canvas.setPointerCapture(event.pointerId);return}
  if (event.button !== 0) return
  holdStart=performance.now();lastDrag=event.screenX;shaking=0
  pressed = true; lastX = event.screenX; lastY = event.screenY
  window.desktopPet.beginDrag()
  canvas.setPointerCapture(event.pointerId)
})
canvas.addEventListener('pointermove', (event) => {
  if(rotation){
    const [x,y,a,b]=rotation
    if(Math.hypot(event.screenX-x,event.screenY-y)>4)canvas.rotated=true
    if(canvas.rotated){prefs.yaw=clamp(a+(event.screenX-x)*.6,-180,180);prefs.pitch=clamp(b+(event.screenY-y)*.3,-24,24)}
    return
  }
  if(!pressed && !event.buttons && performance.now()-hoverTime>70){
    const dist=Math.abs(event.clientX-hoverX);hoverX=event.clientX;hoverTime=performance.now()
    if(dist>1 && ['头','头饰'].includes(partAt(event))) {
      stroke+=Math.min(dist,22)
      if(stroke>innerWidth*.14){stroke=0;life.touch('摸头',clock.elapsedTime)}
    }else stroke=0
  }
  if (!pressed) return
  if (!dragging && Math.hypot(event.screenX - lastX, event.screenY - lastY) < 5) return
  if(!dragging){fixed();api.suspend(true)}
  dragging = true
  lean=clamp((event.screenX-lastDrag)/26);shaking+=Math.abs(event.screenX-lastDrag);lastDrag=event.screenX
  window.desktopPet.dragWindow(event.screenX - lastX, event.screenY - lastY)
})
function release(){
  if(rotation){rotation=null;save()}
  if(dragging){api.suspend(false);if(prefs.drag){landed=clock.elapsedTime;if(shaking>innerWidth*1.7)life.touch('晕',landed)}}
  pressed=dragging=false
}
canvas.addEventListener('pointerup', event => {
  if (pressed && !dragging) interact(event)
  release()
})
canvas.addEventListener('lostpointercapture',release)
window.addEventListener('blur',release)
canvas.ondblclick=()=>{prefs.yaw=prefs.pitch=0;prefs.framing='全身';save()}

document.querySelector('#center').onclick = () => {menu.close();fixed();api.centerWindow()}
document.querySelector('#pass').onclick = () => {menu.close();api.setIgnoreMouseEvents(true)}
document.querySelector('#close').onclick = () => {menu.close();api.hide()}

const clock = new THREE.Clock()
function animate() {
  requestAnimationFrame(animate)
  if(document.hidden)return
  if (model) pose(clock.getElapsedTime())
  renderer.render(scene, camera)
  visuals?.draw(clock.elapsedTime,bones,camera)
}
animate()
