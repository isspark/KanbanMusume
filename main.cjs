const { app, BrowserWindow, Menu, Tray, ipcMain, screen } = require('electron')
const path = require('node:path')

let win
let tray
let petSize = {width: 560, height: 760}
let dragOrigin
let undocked
let panel, desktop, paused=false, summary={}
let hideTimer
function hidePet(){
  if(!summary.effects)return win.hide()
  clearTimeout(hideTimer)
  win.webContents.send('command','exit-effect')
  hideTimer=setTimeout(()=>win?.hide(),330)
}
function showPet(){
  clearTimeout(hideTimer)
  win.show()
  win.webContents.send('command','enter-effect')
}
function settings() {
  if (panel) { panel.show(); panel.focus(); return }
  panel = new BrowserWindow({width:760,height:564,minWidth:580,minHeight:440,autoHideMenuBar:true,alwaysOnTop:true,
    backgroundColor:'#f9f6f1',webPreferences:{preload:path.join(__dirname,'preload.cjs')}})
  panel.setAlwaysOnTop(true,'pop-up-menu')
  panel.on('closed',()=>{panel=null})
  panel.loadFile(path.join(__dirname,'renderer','index.html'),{hash:'settings'})
}
ipcMain.on('panel',settings)
ipcMain.on('command',(_,cmd,value)=>win?.webContents.send('command',cmd,value))
ipcMain.on('summary',(_,state)=>{summary=state;panel?.webContents.send('summary',state)})
ipcMain.handle('current',()=>summary)
ipcMain.on('travel',(_,mode)=>desktop?.reset(mode))
ipcMain.on('suspend',(_,value)=>{paused=value})
function dock(x) {
  const {width,height} = petSize
  const {bounds, workArea} = screen.getDisplayMatching({x,y:win.getBounds().y,width,height})
  const bottom = bounds.y + bounds.height
  const bar = bottom - workArea.y - workArea.height
  win.setBounds({width,height, x:Math.max(bounds.x,Math.min(x,bounds.x+bounds.width-width)), y:bottom-height})
  win.webContents.send('bar-height', Math.max(0,bar))
}
ipcMain.on('dock', (_, enabled) => {
  if (enabled && !undocked) {
    undocked = win.getBounds()
    win.setAlwaysOnTop(true, 'pop-up-menu')
    dock(undocked.x)
  } else if (!enabled && undocked) {
    const a = screen.getDisplayMatching(undocked).workArea
    win.setAlwaysOnTop(true, 'floating')
    win.setBounds({...petSize, x:Math.max(a.x,Math.min(undocked.x,a.x+a.width-petSize.width)),
      y:Math.max(a.y,Math.min(undocked.y,a.y+a.height-petSize.height))})
    undocked = null
  }
})
function centerPet() {
  desktop?.reset()
  win.center()
  if (undocked) dock(win.getBounds().x)
}

function createWindow() {
  win = new BrowserWindow({
    width: 560,
    height: 760,
    minWidth: 224,
    minHeight: 304,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    resizable: false,
    alwaysOnTop: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  win.setAlwaysOnTop(true, 'floating')
  if (process.argv.includes('--check-render')) {
    win.webContents.on('console-message', event => console.log(event.message))
    setTimeout(() => app.exit(1), 46000)
    ipcMain.once('render-ready', async () => {
      if(process.argv.includes('--check-life')) {
        const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
        const capture=async (w,name)=>require('node:fs').writeFileSync(path.join(app.getPath('temp'),`pet-${name}.png`),(await w.webContents.capturePage()).resize({width:640}).toPNG())
        await wait(1650)
        console.log('runtime',summary.physicsStatus,summary.pose)
        if(!summary.physicsStatus?.includes('已启用')) return app.exit(6)
        await capture(win,'standing')
        settings()
        await panel.webContents.executeJavaScript(`new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))`)
        await wait(600)
        await capture(panel,'settings')
        const before=win.getBounds()
        await panel.webContents.executeJavaScript(`document.querySelector('[data-tab="2"]').click(); document.querySelector('[data-value="散步"]').click()`)
        await wait(1100)
        if(summary.mode!=='散步' || win.getBounds().x===before.x && win.getBounds().y===before.y) return app.exit(7)
        await panel.webContents.executeJavaScript(`document.querySelector('[data-value="窗口坐姿"]').click()`)
        await wait(550)
        console.log('window watcher',desktop.watcher())
        if(desktop.watcher()!=='ready')return app.exit(8)
        if(process.argv.includes('--check-perch')) {
          const {spawn}=require('node:child_process')
          const target=spawn('python',['-c',`import tkinter as tk
w=tk.Tk()
w.title('DesktopPet test window')
w.geometry('500x180+160+${Math.round(screen.getPrimaryDisplay().size.height*screen.getPrimaryDisplay().scaleFactor*0.62)}')
w.after(180,w.focus_force)
w.after(2100,lambda:w.geometry('+400+${Math.round(screen.getPrimaryDisplay().size.height*screen.getPrimaryDisplay().scaleFactor*0.62)}'))
w.after(4000,w.destroy)
w.mainloop()`],{windowsHide:true})
          await wait(1850)
          const perch=win.getBounds()
          console.log('perch',summary.pose,perch)
          if(summary.pose!=='窗沿坐')return app.exit(9)
          await wait(1900)
          console.log('followed',win.getBounds())
          if(win.getBounds().x<perch.x+20)return app.exit(10)
          if(target.exitCode===null)await new Promise(resolve=>target.once('exit',resolve))
          await wait(1100)
          if(summary.pose==='窗沿坐')return app.exit(11)
        }
        await panel.webContents.executeJavaScript(`document.querySelector('[data-value="固定"]').click()`)
        panel.close()
        await wait(450)
      }
      if (process.argv.includes('--check-poses')) {
        const page = win.webContents
        const count = await page.executeJavaScript(`document.querySelectorAll('.poses button').length`)
        for (let i=process.argv.includes('--new-only') ? 4 : 0; i<=count; i++) {
          await page.executeJavaScript(`document.querySelector('#motions').showModal(); (document.querySelectorAll('.poses button')[${i}] || document.querySelector('#stop')).click()`)
          await new Promise(resolve => setTimeout(resolve, i ? 2500 : 1400))
          const frame = await page.capturePage()
          require('node:fs').writeFileSync(path.join(app.getPath('temp'), `pet-pose-${i}.png`), frame.resize({height: 380}).toPNG())
        }
      }
      if (process.argv.includes('--check-motions')) {
        const page = win.webContents
        for (let i=0; i<8; i++) {
          await page.executeJavaScript(`document.querySelector('canvas').dispatchEvent(new MouseEvent('contextmenu')); document.querySelectorAll('.clips button')[${i}].click()`)
          await new Promise(resolve => setTimeout(resolve, i ? 1370 : 1050))
          const frame = await page.capturePage()
          require('node:fs').writeFileSync(path.join(app.getPath('temp'), `pet-motion-${i}.png`), frame.resize({height: 260}).toPNG())
        }
      }
      if (process.argv.includes('--check-drag')) {
        const before = win.getBounds()
        await win.webContents.executeJavaScript(`(async () => {
          window.desktopPet.beginDrag()
          for (let i = 0; i < 120; i++) await window.desktopPet.dragWindow(i % 41, i % 27)
        })()`)
        const after = win.getBounds()
        console.log('drag', before, after)
        if (Math.abs(after.x-before.x-37)>2 || Math.abs(after.width-before.width)>2 || Math.abs(after.height-before.height)>2) return app.exit(5)
      }
      if (process.argv.includes('--check-size')) {
        const page = win.webContents
        const original = win.getBounds()
        await page.executeJavaScript(`document.querySelector('#smaller').click()`)
        await new Promise(resolve => setTimeout(resolve, 350))
        if (win.getBounds().height >= original.height) return app.exit(3)
        await page.executeJavaScript(`document.querySelector('canvas').dispatchEvent(new WheelEvent('wheel', {deltaY:-100}))`)
        await new Promise(resolve => setTimeout(resolve, 350))
        console.log('resize', original, win.getBounds())
        if (Math.abs(win.getBounds().height - original.height) > 2) return app.exit(4)
      }
      if (process.argv.includes('--check-clicks')) {
        const page = win.webContents
        page.setAudioMuted(true)
        const [width, height] = win.getContentSize()
        for (const [fraction, group] of [[0.145, 'head'], [0.34, 'body']]) {
          for (const type of ['mouseDown', 'mouseUp']) page.sendInputEvent({ type, x: Math.round(width/2), y: Math.round(height*fraction), button: 'left', clickCount: 1 })
          await new Promise(resolve => setTimeout(resolve, 800))
          const playing = await page.executeJavaScript(`document.querySelector('audio').currentTime > 0 && document.querySelector('audio').src.endsWith('${group}0.wav') && !document.querySelector('#caption').hidden`)
          if (!playing) return app.exit(2)
        }
      }
      const image = await win.webContents.capturePage()
      require('node:fs').writeFileSync(path.join(app.getPath('temp'), 'raiden-check.png'), image.resize({height: 760}).toPNG())
      app.exit(0)
    })
  }
  win.loadFile(path.join(__dirname, 'renderer', 'index.html')).catch((error) => {
    console.error('Failed to load renderer:', error)
    require('electron').dialog.showErrorBox('页面加载失败', error.message)
    app.quit()
  })
  win.on('closed', () => { win = null; panel?.close() })
}

app.whenReady().then(async () => {
  createWindow()
  desktop = require('./desktop.cjs')(win,()=>petSize,()=>paused || undocked)
  tray = new Tray(await app.getFileIcon(process.execPath))
  tray.setToolTip('雷电将军桌面看板娘')
  tray.setContextMenu(Menu.buildFromTemplate([
    { label:'陪伴设置',click:settings },
    { label: '显示/隐藏', click: () => win?.isVisible() ? hidePet() : showPet() },
    { label: '恢复交互并居中', click: () => { win.setIgnoreMouseEvents(false); centerPet(); showPet() } },
    { type: 'separator' },
    { label: '退出', click: () => app.quit() }
  ]))
})

app.on('window-all-closed', () => app.quit())
ipcMain.on('hide-window', hidePet)

ipcMain.handle('pet-size', (event, percent) => {
  const window = BrowserWindow.fromWebContents(event.sender)
  const old = window.getBounds()
  const area = screen.getDisplayMatching(old).workArea
  const max = Math.floor(Math.min(200, area.width / 5.6, area.height / 7.6))
  const scale = Math.min(max, Math.max(40, Math.round(Number(percent) || 100)))
  const width = Math.round(5.6 * scale), height = Math.round(7.6 * scale)
  petSize = {width, height}
  // Keep the feet anchored unless the resized window would leave the work area.
  const x = Math.round(old.x + (old.width - width) / 2)
  if (undocked) { dock(x); return scale }
  const y = old.y + old.height - height
  window.setBounds({ width, height,
    x: Math.max(area.x, Math.min(x, area.x + area.width - width)),
    y: Math.max(area.y, Math.min(y, area.y + area.height - height)) })
  desktop?.sync()
  return scale
})

ipcMain.on('drag-start', event => {
  dragOrigin = BrowserWindow.fromWebContents(event.sender).getBounds()
})
ipcMain.handle('window-drag', (event, { deltaX, deltaY }) => {
  if (!dragOrigin) return
  const window = BrowserWindow.fromWebContents(event.sender)
  if (undocked) return dock(Math.round(dragOrigin.x + deltaX))
  // Reusing the previous rounded bounds compounds fractional Windows DPI errors.
  window.setBounds({ ...petSize, x: Math.round(dragOrigin.x + deltaX), y: Math.round(dragOrigin.y + deltaY) })
})

ipcMain.on('set-ignore-mouse-events', (event, ignore) => {
  BrowserWindow.fromWebContents(event.sender)?.setIgnoreMouseEvents(Boolean(ignore), { forward: true })
})

ipcMain.on('center-window', () => {
  showPet()
  centerPet()
})
