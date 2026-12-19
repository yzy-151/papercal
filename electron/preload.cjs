const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('paperCalAPI', {
  isElectron: true,
  getLaunchSettings: () => ipcRenderer.invoke('launch:get'),
  setLaunchAtLogin: (enabled) => ipcRenderer.invoke('launch:login', enabled),
  createDesktopShortcut: () => ipcRenderer.invoke('launch:shortcut'),
  getWindowState: () => ipcRenderer.invoke('window:get-state'),
  minimize: () => ipcRenderer.invoke('window:minimize'),
  toggleMaximize: () => ipcRenderer.invoke('window:toggle-maximize'),
  close: () => ipcRenderer.invoke('window:close'),
  quit: () => ipcRenderer.invoke('window:quit'),
  setAlwaysOnTop: (flag) => ipcRenderer.invoke('window:set-always-on-top', flag),
  setLayerMode: (mode) => ipcRenderer.invoke('window:set-layer-mode', mode),
  setOpacity: (value) => ipcRenderer.invoke('window:set-opacity', value),
  setWidgetMode: (enabled) => ipcRenderer.invoke('window:set-widget-mode', enabled),
  setLocked: (flag) => ipcRenderer.invoke('window:set-locked', flag),
  snapToBoard: () => ipcRenderer.invoke('window:snap-to-board'),
  setWallpaper: (wallpaperId) => ipcRenderer.invoke('wallpaper:set', wallpaperId),
  pickCustomWallpaper: () => ipcRenderer.invoke('wallpaper:pick-custom'),
  openWallpaperFolder: () => ipcRenderer.invoke('wallpaper:open-folder'),
  onWindowStateChanged: (callback) => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('window-state-changed', listener);
    return () => ipcRenderer.removeListener('window-state-changed', listener);
  },
  loadData: () => ipcRenderer.invoke('data:load'),
  saveData: (data) => ipcRenderer.invoke('data:save', data),
  llmChat: (payload) => ipcRenderer.invoke('llm:chat', payload),
});
