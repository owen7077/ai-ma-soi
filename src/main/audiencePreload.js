'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('onView', callback => {
  ipcRenderer.on('audience:view', (_, view) => callback(view));
});
