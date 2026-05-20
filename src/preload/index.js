import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

// Custom APIs for renderer
const api = {
  selectFile: () => ipcRenderer.invoke('selectFile'),
  selectDirectory: (options) => ipcRenderer.invoke('selectDirectory', options),
  openPath: (targetPath) => ipcRenderer.invoke('openPath', targetPath),
  convertToDzi: (payload) => ipcRenderer.invoke('convertToDzi', payload),
  cancelConversion: () => ipcRenderer.invoke('cancelConversion'),
  onConversionUpdate: (callback) => {
    const listener = (_, payload) => callback(payload)
    ipcRenderer.on('conversion:update', listener)

    return () => {
      ipcRenderer.removeListener('conversion:update', listener)
    }
  }
}

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  window.electron = electronAPI
  window.api = api
}
