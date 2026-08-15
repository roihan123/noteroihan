import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

// Custom APIs for the React frontend
const api = {
  saveNote: (channelId: number, content: string) => ipcRenderer.invoke('save-note', channelId, content),
  getNotes: (channelId: number) => ipcRenderer.invoke('get-notes', channelId),
  // New Channel APIs
  getChannels: (serverId: number) => ipcRenderer.invoke('get-channels', serverId),
  createChannel: (serverId: number, name: string) => ipcRenderer.invoke('create-channel', serverId, name),
  selectFile: () => ipcRenderer.invoke('select-file'),
  // Inside your api object:
  updateNote: (id: number, content: string) => ipcRenderer.invoke('update-note', id, content),
  deleteNote: (id: number) => ipcRenderer.invoke('delete-note', id),
  pasteImage: () => ipcRenderer.invoke('paste-image'),
  updateChannel: (id: number, name: string) => ipcRenderer.invoke('update-channel', id, name),
  getServers: () => ipcRenderer.invoke('get-servers'),
  createServer: (name: string) => ipcRenderer.invoke('create-server', name),
  deleteChannel: (id: number) => ipcRenderer.invoke('delete-channel', id),
  deleteServer: (id: number) => ipcRenderer.invoke('delete-server', id),
  updateServer: (id: number, name: string, imageUrl: string) => ipcRenderer.invoke('update-server', id, name, imageUrl), 
  selectImage: () => ipcRenderer.invoke('select-image')
}

// Use `contextBridge` APIs to expose Electron APIs to
// the renderer only if context isolation is enabled.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}