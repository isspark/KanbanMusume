const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('desktopPet', {
  settings: () => ipcRenderer.send('panel'),
  command: (key,value) => ipcRenderer.send('command',key,value),
  onCommand: fn => ipcRenderer.on('command',(_,key,value)=>fn(key,value)),
  onEnvironment: fn => ipcRenderer.on('environment',(_,state)=>fn(state)),
  summary: state => ipcRenderer.send('summary',state),
  onSummary: fn => ipcRenderer.on('summary',(_,state)=>fn(state)),
  current: () => ipcRenderer.invoke('current'),
  travel: mode => ipcRenderer.send('travel',mode),
  suspend: value => ipcRenderer.send('suspend',value),
  dock: enabled => ipcRenderer.send('dock', enabled),
  onBarHeight: callback => ipcRenderer.on('bar-height', (_, value) => callback(value)),
  resize: percent => ipcRenderer.invoke('pet-size', percent),
  ready: () => ipcRenderer.send('render-ready'),
  hide: () => ipcRenderer.send('hide-window'),
  beginDrag: () => ipcRenderer.send('drag-start'),
  dragWindow: (deltaX, deltaY) => ipcRenderer.invoke('window-drag', { deltaX, deltaY }),
  setIgnoreMouseEvents: (ignore) => ipcRenderer.send('set-ignore-mouse-events', ignore),
  centerWindow: () => ipcRenderer.send('center-window')
})
