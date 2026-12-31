const { contextBridge, ipcRenderer } = require('electron');

// Lets the renderer know it is running inside the Steamivora desktop app,
// read the machine's real capabilities, and drive the in-app update card.
contextBridge.exposeInMainWorld('steamivoraDesktop', {
  isDesktop: true,
  getDeviceInfo: () => ipcRenderer.invoke('steamivora:device-info'),
  // Update card: main -> renderer events, renderer -> main actions.
  onUpdateEvent: (cb) => {
    const listener = (_event, payload) => cb(payload);
    ipcRenderer.on('steamivora:update-event', listener);
    return () => ipcRenderer.removeListener('steamivora:update-event', listener);
  },
  updateAction: (action) => ipcRenderer.send('steamivora:update-action', action),
  updateReady: () => ipcRenderer.send('steamivora:update-ready'),
});
