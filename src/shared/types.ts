export type ThemeMode = 'dark' | 'black' | 'light'

export type UserStatus = 'Online' | 'Idle' | 'Do Not Disturb'

export interface Workspace {
  id: number
  name: string
  iconAttachmentId: string | null
  iconUrl: string | null
  position: number
  createdAt: string
}

export interface Channel {
  id: number
  workspaceId: number
  name: string
  channelType: string
  position: number
  createdAt: string
  noteCount: number
}

export interface Attachment {
  id: string
  noteId: number | null
  originalName: string
  storedName: string
  mimeType: string
  sizeBytes: number
  mediaUrl: string
  createdAt: string
}

export interface Note {
  id: number
  channelId: number
  content: string
  timestamp: string
  updatedAt: string | null
  isEdited: boolean
  isPinned: boolean
  attachments: Attachment[]
}

export interface SearchResult {
  noteId: number
  channelId: number
  channelName: string
  workspaceId: number
  workspaceName: string
  content: string
  timestamp: string
  isPinned: boolean
}

export interface Preferences {
  theme: ThemeMode
  fontSize: string
  accentColor: string
  userStatus: UserStatus
  minimizeToTray: boolean
  lastWorkspaceId: number | null
  lastChannelId: number | null
}

export interface ExportResult {
  path: string
  noteCount: number
  fileCount: number
  attachmentCount: number
}

export interface BootstrapPayload {
  workspaces: Workspace[]
  preferences: Preferences
  migratedFromLegacy: boolean
}

export interface ToastItem {
  id: string
  kind: 'info' | 'success' | 'error'
  message: string
}

export const ACCENT_PRESETS = [
  { name: 'Cobalt', hex: '#5b6cf9' },
  { name: 'Emerald', hex: '#1fa368' },
  { name: 'Coral', hex: '#e24d57' },
  { name: 'Amber', hex: '#d99a1e' },
  { name: 'Orchid', hex: '#c84b9e' },
  { name: 'Teal', hex: '#1598a6' }
] as const

export const FONT_SIZE_PRESETS = [
  { label: 'Compact (13px)', value: '13px' },
  { label: 'Default (15px)', value: '15px' },
  { label: 'Comfortable (17px)', value: '17px' },
  { label: 'Large (19px)', value: '19px' }
] as const
