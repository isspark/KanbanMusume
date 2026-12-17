import './panel.css'
import {modes} from './preferences.js'
const api=window.desktopPet
const tabs=['日常互动','动作与姿势','桌面活动','画面与视角','声音与常规']
document.title='陪伴设置 · 雷电将军'
document.querySelector('#app').innerHTML=`<aside><div class="crest">影</div><h1>雷电将军</h1>
  <nav>${tabs.map((v,i)=>`<button data-tab="${i}">${v}</button>`).join('')}</nav><footer>桌面陪伴　0.7.0</footer></aside>
  <main><header><h2></h2><span id="state"></span></header><article></article><p id="hint"></p></main>`
const $=selector=>document.querySelector(selector)
let state=await api.current(), tab=0
function row(key,title,desc,min,max,step=1) {
  const range=min!=null
  return `<label><span>${title}<small>${desc}</small></span>${range?`<output id="${key}Value"></output>`:''}<input id="${key}" type="${range?'range':'checkbox'}" min="${min}" max="${max}" step="${step}"></label>`
}
function buttons(key,list) {return `<div class="choices">${list.map(v=>`<button data-key="${key}" data-value="${v}">${v}</button>`).join('')}</div>`}
function render(){
  $('h2').textContent=tabs[tab]
  document.querySelectorAll('nav button').forEach((b,i)=>b.setAttribute('aria-pressed',i===tab))
  $('article').innerHTML=[
    row('gaze','目光跟随','视线先移动，头部和肩膀稍后跟上')+row('emotion','表情与心情','轻抚头发、点击脸颊或长按试试看')+row('drag','提起与落地','拖动时随速度倾斜，放下时屈膝')+row('idle','按作息休息','空闲 3 分钟坐下，30 分钟入睡。手选姿势优先')+row('auto','随机小动作','站立时每隔 30–60 秒活动一次'),
    `<h3>保持姿势</h3>${buttons('pose',state.poses||[])}<h3>单次动作</h3>${buttons('pose',state.clips||[])}${buttons('pose',['回到待机','随机一个'])}`,
    `<h3>移动方式</h3>${buttons('mode',modes.slice(0,6))}<small>选择「去鼠标处」后，2 秒内将指针移到目的地。拖动角色可停止移动。</small><h3>跟随前台窗口</h3>${buttons('mode',modes.slice(6))}<small>选择后切换到上方留有空间的普通窗口。仅在本机读取窗口边界，不读取内容。</small>`,
    row('physics','衣发物理','长辫、衣袖与裙摆的惯性')+row('toon','卡通光影','轮廓、边缘光与发丝高光')+row('effects','雷光','出入场、流动微粒与点击电弧')+row('shadow','脚下柔影','贴地时显示')+row('autoLight','自动曝光','根据角色明暗调整，夜间降低亮度')+row('light','亮度','',65,135)+buttons('framing',['全身','半身','头像'])+buttons('yaw',['正面','侧面','背面'])+row('yaw','旋转','按住右键拖动也可以旋转',-180,180)+row('pitch','俯仰','双击角色恢复默认视角',-24,24),
    row('scale','显示大小','受当前屏幕可用高度限制',40,200,10)+row('muted','静音','保留动作与字幕')+row('volume','语音音量','',0,100)+buttons('util',['显示并居中','点击穿透','隐藏角色'])+'<small>开启穿透后，使用托盘或「显示并居中」恢复。所有设置本地保存，移动模式启动时重置。</small>'
  ][tab]
  refresh(state)
}
function refresh(s){
  state=s
  $('#state').textContent=[s.mood,s.pose].filter(Boolean).join(' · ')
  $('#hint').textContent=s.hint||`${s.physicsStatus||'准备中'}　·　${s.mode||'固定'}`
  document.querySelectorAll('input').forEach(i=>{
    if(i.type==='checkbox') i.checked=!!s[i.id]
    else { if(document.activeElement!==i)i.value=s[i.id]; i.previousElementSibling.value=i.value+(['yaw','pitch'].includes(i.id)?'°':'%') }
  })
  document.querySelectorAll('[data-key]').forEach(b=>b.setAttribute('aria-pressed',s[b.dataset.key]===b.dataset.value))
}
document.onclick=e=>{
  const d=e.target.dataset
  if(d.tab!=null){tab=+d.tab;render()}
  if(d.key)api.command(d.key,d.value)
}
document.oninput=({target:i})=>{
  const val=i.type==='checkbox'?i.checked:+i.value
  if(i.type==='range') i.previousElementSibling.value=val+(['yaw','pitch'].includes(i.id)?'°':'%')
  api.command(i.id,val)
}
document.onkeydown=e=>{if(e.key==='Escape')window.close()}
api.onSummary(refresh)
render()
