import { ElectronAPI } from '@electron-toolkit/preload'

declare global {
  interface Window {
    electron: ElectronAPI
    api: {
      saveNote: (channelId: number, content: string) => Promise<any>
      getNotes: (channelId: number) => Promise<any[]>
      getChannels: (serverId: number) => Promise<any[]>
      createChannel: (serverId: number, name: string) => Promise<any>
      selectFile: () => Promise<string | null>
      updateNote: (id: number, content: string) => Promise<any>
      deleteNote: (id: number) => Promise<any>
    }
  }
}