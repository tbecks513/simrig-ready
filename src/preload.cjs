const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('simRig', {
  getState: () => ipcRenderer.invoke('state:get'),
  runPreflight: (options) => ipcRenderer.invoke('preflight:run', options),
  saveSnapshot: (options) => ipcRenderer.invoke('snapshot:save', options),
  getFixDetails: (options) => ipcRenderer.invoke('fix:details', options),
  applyFix: (options) => ipcRenderer.invoke('fix:apply', options),
  undoFix: (options) => ipcRenderer.invoke('fix:undo', options),
  exportDiagnostics: (payload) => ipcRenderer.invoke('diagnostics:export', payload),
  launchDependency: (id) => ipcRenderer.invoke('dependency:launch', { id })
});
