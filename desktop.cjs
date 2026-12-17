const { screen, powerMonitor, BrowserWindow } = require('electron')

// Only inspect the active window's bounds, never its contents or title.
function watchWindow() {
  const ffi = require('koffi')
  const lib = ffi.load('user32.dll')
  const foreground = lib.func('uintptr_t GetForegroundWindow()')
  const visible = lib.func('int IsWindowVisible(uintptr_t)')
  const minimized = lib.func('int IsIconic(uintptr_t)')
  const zoomed = lib.func('int IsZoomed(uintptr_t)')
  const rect = lib.func('int GetWindowRect(uintptr_t, _Out_ int32_t *)')
  let target
  return () => {
    const hwnd = foreground()
    if (hwnd && !BrowserWindow.getAllWindows().some(w => Number(w.getNativeWindowHandle().readBigUInt64LE()) === Number(hwnd))) target = hwnd
    if (!target || !visible(target) || minimized(target) || zoomed(target)) return null
    const r = Buffer.alloc(16)
    if (!rect(target,r)) return null
    const point = i => screen.screenToDipPoint({x:r.readInt32LE(i),y:r.readInt32LE(i+4)})
    const a=point(0), b=point(8)
    if (b.x-a.x < 240 || b.y-a.y < 120) return null
    return {x:(a.x+b.x)/2, y:a.y, target}
  }
}

module.exports = function desktop(win, size, suspended) {
  let mode='固定', direction=1, goal, follow, jumped=0, lastTarget, edge=0, last=Date.now(), watcher='off'
  let x=0, y=0, idle=0, poll=0, target, lastMove=0, previous={}
  function reset(next='固定') {
    mode=next
    const pos=win.getBounds()
    x=pos.x; y=pos.y; goal=null; lastTarget=null; target=null; edge=0; poll=0
    if (mode==='去鼠标处') goal={wait:Date.now()+2000}
    if (mode==='下一屏') {
      const displays=screen.getAllDisplays()
      const index=displays.findIndex(d=>d.id===screen.getDisplayMatching(pos).id)
      const area=displays[(index+1)%displays.length].workArea
      goal={x:area.x+area.width/2,y:area.y+area.height}
    }
  }
  const tick=setInterval(()=>{
    const now=Date.now(), dt=Math.min(0.06,(now-last)/1000)
    last=now
    if (win.isDestroyed() || !win.isVisible() || win.isMinimized()) return
    const cursor=screen.getCursorScreenPoint(), box=win.getBounds()
    const {width:w,height:h}=size()
    let walk=0, posture='', jump=0, hint=''
    if (now>=poll) {
      idle=powerMonitor.getSystemIdleTime(); poll=now+220
      if (mode.startsWith('窗口')) {
        try { follow ??= watchWindow(); target=follow();watcher='ready' }
        catch (e) { console.warn(e.message); target=null;watcher='unavailable' }
      }
    }
    if (mode!=='固定' && !suspended()) {
      if (goal?.wait) {
        if (now<goal.wait) return
        goal=cursor
      }
      const dest = goal || (mode==='追随鼠标' ? cursor : target)
      const a = dest ? screen.getDisplayNearestPoint({x:Math.round(dest.x),y:dest.y}).workArea : screen.getDisplayMatching(box).workArea
      const clamp=(v,l,r)=>Math.max(l,Math.min(v,r))
      const maxX=a.x+a.width-w, floor=a.y+a.height-h
      let tx=direction===1?maxX:a.x, ty=floor, speed=mode==='跑步'?215:95
      if (mode.startsWith('窗口')) {
        const perch=mode==='窗口坐姿'?0.67:mode==='窗口趴卧'?0.88:0.58
        if (target && target.y-a.y>h*(perch-0.18)) {
          if (lastTarget!==target.target) jumped=now
          lastTarget=target.target
          posture=mode==='窗口趴卧'?'趴着休息':mode==='窗口探头'?'半蹲':'窗沿坐'
          tx=target.x-w/2; ty=target.y-h*perch
          speed=1450
        } else {
          if (lastTarget) {jumped=now;lastTarget=null}
          hint=watcher==='unavailable'?'无法读取窗口位置，请切换为固定模式':'等待有上沿空间的普通窗口'; tx=x; speed=660
        }
        jump=Math.sin(Math.PI*Math.min(1,(now-jumped)/550))
      } else if (dest) {
        tx=dest.x-w/2; ty=dest.y-h*0.91
        speed=mode==='下一屏'?1000:220
      } else if (Math.abs(tx-x)<3 && Math.abs(ty-y)<4) {
        if (!edge) edge=now+1700
        if (now>edge) {direction*=-1;edge=0}
        else posture='探头'
      }
      tx=clamp(tx,a.x,maxX); ty=clamp(ty,a.y-(posture && target ? h*0.18:0),floor)
      const dx=tx-x, dy=ty-y, distance=Math.hypot(dx,dy)
      if (distance>2) {
        const f=Math.min(1,speed*dt/distance)
        x+=dx*f; y+=dy*f
        if (!mode.startsWith('窗口')) walk=Math.sign(dx || 1)*speed/100
      } else if (goal) reset()
      const nx=Math.round(x), ny=Math.round(y-jump*38)
      if (Math.abs(box.x-nx)>1 || Math.abs(box.y-ny)>1) win.setBounds({x:nx,y:ny,width:w,height:h})
    }
    if (now-lastMove>180 || mode!=='固定' || cursor.x!==previous.x || cursor.y!==previous.y) {
      previous=cursor
      lastMove=now
      win.webContents.send('environment',{idle, mode, posture, walk, jump, hint,
        x:cursor.x-box.x, y:cursor.y-box.y})
    }
  },40)
  win.once('closed',()=>clearInterval(tick))
  return {reset, watcher:()=>watcher, sync:()=>{const b=win.getBounds(); x=b.x;y=b.y}}
}
