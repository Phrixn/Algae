const { contextBridge, ipcRenderer, webUtils } = require('electron');
const CHANNELS = ['state', 'toast', 'volume', 'open', 'fullscreen', 'section', 'recapture', 'dockShown', 'pointer'];

contextBridge.exposeInMainWorld('ontos', {
  init: () => ipcRenderer.invoke('init'),
  act: (name, ...args) => ipcRenderer.invoke('act', name, ...args),
  on: (channel, fn) => { if (CHANNELS.includes(channel)) ipcRenderer.on(channel, (e, data) => fn(data)); },
  mouse: (over) => ipcRenderer.send('mouse', over),
  hits: (rects) => ipcRenderer.send('hits', rects),
  bounds: () => ipcRenderer.sendSync('bounds'),
  dragFile: (p) => ipcRenderer.send('dragFile', p),
  pathOf: (file) => webUtils.getPathForFile(file),
});
