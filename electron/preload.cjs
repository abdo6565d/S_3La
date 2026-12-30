const { contextBridge } = require('electron');

// Lets the renderer know it is running inside the Steamivora desktop app.
contextBridge.exposeInMainWorld('steamivoraDesktop', { isDesktop: true });
