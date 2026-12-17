export function routine(idle,hour) {
  if(idle>=1800 || (hour<6 && idle>=180)) return '蜷身小睡'
  if(idle>=900 || (hour>=22 && idle>=300)) return '侧卧'
  if(idle>=600) return '抱膝坐'
  if(idle>=300) return '托腮发呆'
  if(idle>=180) return hour>=12 && hour<14?'趴着休息':'盘腿坐'
  if(idle>=60) return '舒展双臂'
  if(idle>=30) return '整理'
  if(idle>=10) return '环顾'
  return ''
}

export function timeOfDay(hour) {
  return hour<6?'夜深了，安心休息吧。':hour<9?'早安，今天也一起努力吧。':hour<12?'专心做事吧，我在这里。':hour<14?'午间了，休息一会吧。':hour<17?'泡杯茶，慢慢来。':hour<22?'今天辛苦了。':'记得早点休息。'
}

const expressions={开心:['にこり',0.75],害羞:['なごみ',0.6],生气:['怒り',0.85],困倦:['じと目',0.57],好奇:['上',0.55],无聊:['ジト目',0.46],惊讶:['びっくり',0.58],委屈:['困る',0.78],得意:['にやり',0.65]}
export function companion(){
  let mood='平静', last=-10, count=0, affection=0, kind='',energy=1
  const recent=[]
  function touch(part,t){
    count=t-last<3?count+1:1
    last=t;kind=part
    recent.push(t)
    while(recent[0]<t-1.8)recent.shift()
    affection=Math.max(0,Math.min(10,affection+(['摸头','手','头'].includes(part)?1:-0.2)))
    mood=recent.length>=5?'生气':part==='摸头'?(count>1?'害羞':'开心'):
      part==='晕'?'委屈':part==='脸'?'惊讶':part==='手'?'开心':part==='头饰'?'得意':
      part==='头'?(affection>3?'害羞':'开心'):'好奇'
  }
  function update(b,mesh,t,dt,env,enabled,sleep){
    const age=t-last
    energy=1-Math.min(1,env.idle/1800)
    const name=!enabled?'平静':sleep?'困倦':age<4?mood:energy<=0.5?'困倦':env.idle>120?'无聊':'平静'
    const weights=mesh.morphTargetInfluences, map=mesh.morphTargetDictionary
    for(const [key,[face,value]] of Object.entries(expressions)){
      const index=map[face]
      if(index!==undefined) weights[index]+=((key===name?value:0)-weights[index])*(1-Math.exp(-dt*6))
    }
    if(!sleep && age<2) {
      const k=Math.sin(Math.PI*age/2)**2
      if(name==='生气'){b['頭'].rotation.y+=0.48*k; b['上半身'].rotation.y+=0.21*k}
      else if(kind==='摸头'||name==='害羞'){weights[map['まばたき']]=Math.max(weights[map['まばたき']],k);b['頭'].rotation.x+=0.15*k; b['頭'].rotation.y-=0.18*k}
      else if(kind==='脸'){weights[map['まばたき']]=Math.max(weights[map['まばたき']],Math.max(0,1-Math.abs(age-.19)*6));b['頭'].rotation.x-=0.14*k}
      else if(kind==='袖'){b['頭'].rotation.set(0.29*k,-0.4*k,0);b['右腕'].rotation.z-=0.3*k}
      else if(kind==='辫'){b['頭'].rotation.y+=0.73*k;b['上半身'].rotation.y+=0.26*k}
      else if(kind==='头饰'){b['左腕'].rotation.z+=1.55*k;b['左ひじ'].rotation.z+=1.97*k;b['頭'].rotation.z-=0.12*k}
      else if(kind==='脚'){b['左足D'].rotation.x-=0.29*k;b['左ひざD'].rotation.x+=0.63*k}
      else if(kind==='长按'){b['頭'].rotation.z+=0.21*k;b['上半身'].rotation.x+=0.12*k}
      else if(kind==='晕')b['頭'].rotation.z+=0.24*k*Math.sin(age*12)
    }
    return name
  }
  return {touch,update}
}
