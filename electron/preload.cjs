const { contextBridge, ipcRenderer } = require('electron');

// Lets the renderer know it is running inside the Steamivora desktop app,
// and read the machine's real capabilities for the Settings panel.
contextBridge.exposeInMainWorld('steamivoraDesktop', {
  isDesktop: true,
  getDeviceInfo: () => ipcRenderer.invoke('steamivora:device-info'),
});
