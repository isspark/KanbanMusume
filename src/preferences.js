export const defaults={gaze:true, emotion:true, idle:true, physics:true, effects:true, toon:true, shadow:true,
  light:100, volume:80, pitch:0, yaw:0, framing:'全身', autoLight:false, drag:true}
export const modes=['固定','散步','跑步','追随鼠标','去鼠标处','下一屏','窗口坐姿','窗口趴卧','窗口探头']
export const prefs={...defaults,...JSON.parse(localStorage.getItem('preferences')||'{}')}
