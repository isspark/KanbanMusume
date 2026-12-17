// Local rotations in radians, blended over the current breathing pose.
const clips = [
  ['挥手问好', 3.2, (turn, face, t) => {
    turn('右腕', 0, 0, -0.95)
    turn('右ひじ', 0, 0, -1.95 + 0.21 * Math.sin(11*t))
    turn('右手首', 0, 0.55, 0.32 * Math.sin(11*t - 0.6))
    turn('頭', 0, 0, -0.12)
    face('口角上げ', 0.85)
  }],
  ['俏皮眨眼', 2.3, (turn, face, t) => {
    turn('上半身', 0.1, -0.15, 0.11)
    turn('頭', 0, 0.13, 0.16)
    face('ウィンク', Math.max(0, 1 - Math.abs(t-1) * 2.1))
    face('口角上げ', 1)
    face('あ', 0.18)
  }],
  ['优雅谢幕', 4, (turn, face) => {
    turn('上半身', 0.44, 0, 0)
    turn('首', 0.11, 0, 0)
    turn('右ひじ', -0.54, 0.55, 0.84)
    turn('左腕', 0, 0, 0.58)
    face('まばたき', 1)
  }],
  ['轻快律动', 5.6, (turn, face, t) => {
    const beat = Math.sin(5*t)
    turn('上半身', 0.04*Math.cos(10*t), 0.24*Math.cos(5*t), 0.15*beat)
    turn('頭', 0.07*Math.sin(10*t), 0, -0.1*beat)
    turn('左腕', 0, 0, 0.76 + 0.42*beat)
    turn('右腕', 0, 0, -0.76 + 0.42*beat)
    turn('左ひじ', -0.25, -0.3, 0.82)
    turn('右ひじ', -0.25, 0.3, -0.82)
    face('口角上げ', 0.95)
  }],
  ['舒展双臂', 4.6, (turn, face, t) => {
    turn('上半身', -0.09, 0, 0.05*Math.sin(2*t))
    turn('左腕', 0, 0, 1.65)
    turn('右腕', 0, 0, -1.65)
    turn('左ひじ', 0, 0, 0.72)
    turn('右ひじ', 0, 0, -0.85)
    turn('頭', -0.15, 0, 0)
    face('まばたき', 0.96)
  }],
  ['威严巡视', 4.8, (turn, face, t) => {
    const scan = Math.sin(t*1.31)
    turn('上半身', 0, 0.28*scan, 0)
    turn('頭', -0.08, 0.41*scan, 0)
    turn('左腕', 0, 0, 0.31)
    turn('左ひじ', -0.2, -0.2, -0.87)
    face('真面目', 0.65)
  }],
  ['困倦打盹', 5, (turn, face, t) => {
    const nod = 0.5 - 0.5*Math.cos(3*t)
    turn('上半身', 0.13, 0, -0.07)
    turn('首', 0.1, 0, 0)
    turn('頭', 0.13 + 0.23*nod, 0, -0.16)
    face('まばたき', 1)
    face('あ', 0.2*nod)
  }],
  ['惊喜欢呼', 3, (turn, face, t) => {
    const lift = 0.14*Math.sin(t*10)
    turn('左腕', 0, 0, 1.13 + lift)
    turn('右腕', 0, 0, -1.13 - lift)
    turn('左ひじ', 0, 0, 1.68)
    turn('右ひじ', 0, 0, -1.77)
    turn('頭', -0.08, 0, 0.09)
    face('あ', 0.48)
    face('口角上げ', 1)
  }]
]

const poses = ['半蹲','深蹲','侧卧','蜷身小睡','盘腿坐','抱膝坐','跪坐','趴着休息','托腮发呆','任务栏晃腿'].map(name => [name, Infinity, () => {}])
export function motionPlayer(menu, canvas, onManual) {
  let current, previous, start, next, pending, fade
  let manual=false, route=[], until=0, destination, source=''
  const auto = menu.querySelector('#auto')
  auto.checked = localStorage.getItem('autoMotion') !== 'false'
  const now = () => performance.now()/1000
  function schedule() { next = now() + 30 + Math.random()*30 }
  schedule()
  auto.onchange = () => { localStorage.setItem('autoMotion', auto.checked); schedule() }
  const path=['半蹲','深蹲','盘腿坐','抱膝坐','侧卧','蜷身小睡']
  const all=[...poses,...clips,['窗沿坐',Infinity,()=>{}]]
  const byName=name=>all.find(c=>c[0]===name)
  function select(clip,origin='manual') {
    if (origin==='manual') onManual()
    source=origin
    manual=origin==='manual' && !!clip
    destination=clip
    const from=path.indexOf(current?.[0]), to=path.indexOf(clip?.[0])
    route=[];until=0
    if (origin!=='desktop' && (from>=0 || !current) && (to>=0 || !clip)) {
      for(let i=from+Math.sign(to-from); i!==to; i+=Math.sign(to-from)) route.push(byName(path[i]))
    }
    if (route.length) route.push(clip)
    if (clip === current && !fade) { if(origin==='manual')menu.close(); return }
    schedule()
    if (poses.includes(current) || current?.[1]===Infinity || !current) {
      current=route.length?route.shift():clip
      if (clips.includes(clip)) previous=clip
      start=now();pending=fade=null
      if(route.length) until=start+0.39
    } else {
      pending = clip
      fade ??= now()
    }
    if(origin==='manual')menu.close()
  }
  function random(origin) {
    const pool = clips.filter(clip => clip !== previous)
    select(pool[Math.floor(Math.random()*pool.length)],origin)
  }
  for (const clip of [...poses, ...clips]) {
    const button = document.createElement('button')
    button.textContent = clip[0]
    button.onclick = () => select(clip)
    menu.querySelector(poses.includes(clip) ? '.poses' : '.clips').append(button)
  }
  menu.querySelector('#random').onclick = () => random('manual')
  menu.querySelector('#stop').onclick = () => select(null)
  menu.onclick = event => { if (event.target === menu) menu.close() }
  menu.addEventListener('beforetoggle', event => {
    if (event.newState === 'open') menu.querySelectorAll('.poses button').forEach((button,i) => {
      button.setAttribute('aria-pressed', String(poses[i] === (pending || current)))
    })
  })
  canvas.oncontextmenu = event => { event.preventDefault(); if(!canvas.rotated) menu.showModal() }
  const reset = new Set()
  return {
    poses:poses.map(c=>c[0]), clips:clips.map(c=>c[0]),
    get manual(){return manual}, get source(){return source},
    get name(){return destination?.[0] || current?.[0] || '待机'},
    play(name,origin='manual') {
      if(name==='随机一个') return random(origin)
      select(byName(name)||null,origin)
    },
    interrupt: () => { if (current && current[1]!==Infinity) select(null,'touch') },
    update(bones, model, busy) {
      const time = now()
      const weights = model.morphTargetInfluences
      for (const index of reset) weights[index] = 0
      reset.clear()
      if (until && time>=until) {
        current=route.shift(); start=time; until=route.length?time+0.39:0
      }
      if (!current && !pending && auto.checked && !busy && !menu.open && !document.hidden && time >= next) random('random')
      if (!current && pending) {
        current = previous = pending
        pending = fade = null
        start = time
      }
      if (!current) return
      const [, duration, animate] = current
      const t = time - start
      const ramp = duration === Infinity ? 1.15 : Math.min(0.85, duration*0.29)
      const entry = Math.min(1, ((fade ?? time)-start)/ramp)
      const exit = fade == null ? 0 : (time-fade)/(duration === Infinity ? 1 : 0.3)
      const u = Math.min(entry-exit, (duration-t)/ramp)
      if (u < 0) { current = null; if(!pending){manual=false;destination=null}; schedule(); return }
      const mix = u*u*(3-2*u)
      function turn(name, x, y, z) {
        const r = bones[name].rotation
        r.set(r.x+x*mix, r.y+y*mix, r.z+z*mix)
      }
      function face(name, value) {
        const i = model.morphTargetDictionary[name]
        if (i == null) return
        if (!['まばたき','口角上げ','あ'].includes(name)) reset.add(i)
        weights[i] += (value-weights[i])*mix
      }
      animate(turn, face, t)
      return [current[0], t, duration===Infinity?1:mix, duration===Infinity]
    }
  }
}
