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
      pasteImage: () => Promise<string | null>
      updateChannel: (id: number, name: string) => Promise<any>
      deleteChannel: (id: number) => Promise<any>
      getServers: () => Promise<any[]>
      createServer: (name: string) => Promise<any>
      updateServer: (id: number, name: string, imageUrl: string) => Promise<void>;
      deleteServer: (id: number) => Promise<any>
      updateServer: (id: number, name: string, imageUrl: string) => Promise<void>;
      selectImage: () => Promise<string | null>;
    }
  }
}