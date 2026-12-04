import { invoke } from '@tauri-apps/api/core'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'
import { getCurrentWebview } from '@tauri-apps/api/webview'
import { open, save } from '@tauri-apps/plugin-dialog'
import type {
  Attachment,
  BootstrapPayload,
  Channel,
  ExportResult,
  Note,
  Preferences,
  SearchResult,
  Workspace
} from './types'

export interface VaultClient {
  readonly isDesktop: boolean
  bootstrap(): Promise<BootstrapPayload>

  listWorkspaces(): Promise<Workspace[]>
  createWorkspace(name: string): Promise<Workspace>
  updateWorkspace(id: number, name: string, removeIcon?: boolean): Promise<Workspace>
  pickAndSetWorkspaceIcon(id: number): Promise<Workspace | null>
  deleteWorkspace(id: number): Promise<number>

  listChannels(workspaceId: number): Promise<Channel[]>
  listAllChannels(): Promise<Channel[]>
  createChannel(workspaceId: number, name: string): Promise<Channel>
  updateChannel(id: number, name: string): Promise<Channel>
  deleteChannel(id: number): Promise<number>

  listNotes(channelId: number): Promise<Note[]>
  createNote(channelId: number, content: string, attachmentIds: string[]): Promise<Note>
  updateNote(id: number, content: string): Promise<Note>
  togglePinNote(id: number, pinned: boolean): Promise<Note>
  deleteNote(id: number): Promise<number>

  pickAndStageFiles(): Promise<Attachment[]>
  stageAttachmentPaths(paths: string[]): Promise<Attachment[]>
  stageAttachmentBytes(
    bytes: Uint8Array,
    originalName: string,
    mimeType?: string
  ): Promise<Attachment>
  pasteClipboardImage(): Promise<Attachment | null>
  discardAttachment(attachmentId: string): Promise<void>
  onNativeFileDrop(handlers: {
    onEnter: () => void
    onLeave: () => void
    onDrop: (paths: string[]) => void
  }): Promise<() => void>

  searchNotes(query: string, channelId?: number | null, limit?: number): Promise<SearchResult[]>
  getPreferences(): Promise<Preferences>
  updatePreferences(patch: Partial<Preferences>): Promise<Preferences>

  exportChannelMarkdown(channelId: number, channelName: string): Promise<ExportResult | null>
  exportWorkspaceMarkdown(workspaceId: number, workspaceName: string): Promise<ExportResult | null>

  openExternalUrl(url: string): Promise<void>
  openManagedMedia(attachment: Attachment): Promise<void>
  onQuickCapture(handler: () => void): Promise<() => void>
}

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

function isMobileUserAgent(): boolean {
  return typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
}

async function shareOrDownloadMarkdown(filename: string, content: string): Promise<void> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const file = new File([content], filename, { type: 'text/markdown' })
    if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
      await navigator.share({ title: filename, files: [file] })
      return
    }
  }
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

function pickBrowserFiles(options: { accept?: string; multiple?: boolean }): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    if (options.accept) input.accept = options.accept
    if (options.multiple) input.multiple = true
    input.style.display = 'none'
    document.body.appendChild(input)

    const cleanup = (): void => {
      input.remove()
    }
    input.addEventListener('change', () => {
      const files = Array.from(input.files ?? [])
      cleanup()
      resolve(files)
    })
    input.addEventListener('cancel', () => {
      cleanup()
      resolve([])
    })
    input.click()
  })
}

class TauriVaultAdapter implements VaultClient {
  readonly isDesktop = true

  bootstrap(): Promise<BootstrapPayload> {
    return invoke<BootstrapPayload>('bootstrap')
  }

  listWorkspaces(): Promise<Workspace[]> {
    return invoke<Workspace[]>('list_workspaces')
  }

  createWorkspace(name: string): Promise<Workspace> {
    return invoke<Workspace>('create_workspace', { name })
  }

  updateWorkspace(id: number, name: string, removeIcon = false): Promise<Workspace> {
    return invoke<Workspace>('update_workspace', { id, name, removeIcon })
  }

  async pickAndSetWorkspaceIcon(id: number): Promise<Workspace | null> {
    if (isMobileUserAgent()) {
      const [file] = await pickBrowserFiles({ accept: 'image/*', multiple: false })
      if (!file) return null
      const bytes = Array.from(new Uint8Array(await file.arrayBuffer()))
      return invoke<Workspace>('set_workspace_icon_bytes', {
        id,
        bytes,
        originalName: file.name || 'icon.png',
        mimeType: file.type || null
      })
    }
    const selected = await open({
      title: 'Choose Workspace Icon',
      multiple: false,
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }]
    })
    if (!selected || Array.isArray(selected)) return null
    return invoke<Workspace>('set_workspace_icon', { id, sourcePath: selected })
  }

  deleteWorkspace(id: number): Promise<number> {
    return invoke<number>('delete_workspace', { id })
  }

  listChannels(workspaceId: number): Promise<Channel[]> {
    return invoke<Channel[]>('list_channels', { workspaceId })
  }

  listAllChannels(): Promise<Channel[]> {
    return invoke<Channel[]>('list_all_channels')
  }

  createChannel(workspaceId: number, name: string): Promise<Channel> {
    return invoke<Channel>('create_channel', { workspaceId, name })
  }

  updateChannel(id: number, name: string): Promise<Channel> {
    return invoke<Channel>('update_channel', { id, name })
  }

  deleteChannel(id: number): Promise<number> {
    return invoke<number>('delete_channel', { id })
  }

  listNotes(channelId: number): Promise<Note[]> {
    return invoke<Note[]>('list_notes', { channelId })
  }

  createNote(channelId: number, content: string, attachmentIds: string[]): Promise<Note> {
    return invoke<Note>('create_note', { channelId, content, attachmentIds })
  }

  updateNote(id: number, content: string): Promise<Note> {
    return invoke<Note>('update_note', { id, content })
  }

  togglePinNote(id: number, pinned: boolean): Promise<Note> {
    return invoke<Note>('toggle_pin_note', { id, pinned })
  }

  deleteNote(id: number): Promise<number> {
    return invoke<number>('delete_note', { id })
  }

  async pickAndStageFiles(): Promise<Attachment[]> {
    if (isMobileUserAgent()) {
      const files = await pickBrowserFiles({
        accept: 'image/*,video/*,audio/*,.pdf,.txt,.md,.zip',
        multiple: true
      })
      const staged: Attachment[] = []
      for (const file of files) {
        const bytes = new Uint8Array(await file.arrayBuffer())
        const att = await this.stageAttachmentBytes(
          bytes,
          file.name || `file-${Date.now()}`,
          file.type || undefined
        )
        staged.push(att)
      }
      return staged
    }
    const selected = await open({
      title: 'Attach Files to Note',
      multiple: true,
      filters: [
        {
          name: 'Media & Documents',
          extensions: [
            'png',
            'jpg',
            'jpeg',
            'gif',
            'webp',
            'mp4',
            'webm',
            'mp3',
            'wav',
            'ogg',
            'pdf',
            'txt',
            'md',
            'zip'
          ]
        },
        { name: 'All Files', extensions: ['*'] }
      ]
    })
    if (!selected) return []
    const paths = Array.isArray(selected) ? selected : [selected]
    return this.stageAttachmentPaths(paths)
  }

  async stageAttachmentPaths(paths: string[]): Promise<Attachment[]> {
    const staged: Attachment[] = []
    for (const sourcePath of paths) {
      const att = await invoke<Attachment>('stage_attachment_file', { sourcePath })
      staged.push(att)
    }
    return staged
  }

  async onNativeFileDrop(handlers: {
    onEnter: () => void
    onLeave: () => void
    onDrop: (paths: string[]) => void
  }): Promise<() => void> {
    if (isMobileUserAgent()) return () => {}
    const unlisten = await getCurrentWebview().onDragDropEvent((event) => {
      if (event.payload.type === 'enter' || event.payload.type === 'over') {
        handlers.onEnter()
      } else if (event.payload.type === 'drop') {
        handlers.onLeave()
        handlers.onDrop(event.payload.paths)
      } else {
        handlers.onLeave()
      }
    })
    return unlisten
  }

  stageAttachmentBytes(
    bytes: Uint8Array,
    originalName: string,
    mimeType?: string
  ): Promise<Attachment> {
    return invoke<Attachment>('stage_attachment_bytes', {
      bytes: Array.from(bytes),
      originalName,
      mimeType: mimeType ?? null
    })
  }

  pasteClipboardImage(): Promise<Attachment | null> {
    return invoke<Attachment | null>('paste_clipboard_image')
  }

  discardAttachment(attachmentId: string): Promise<void> {
    return invoke<void>('discard_attachment', { attachmentId })
  }

  searchNotes(query: string, channelId?: number | null, limit = 50): Promise<SearchResult[]> {
    return invoke<SearchResult[]>('search_notes', {
      query,
      channelId: channelId ?? null,
      limit
    })
  }

  getPreferences(): Promise<Preferences> {
    return invoke<Preferences>('get_preferences')
  }

  updatePreferences(patch: Partial<Preferences>): Promise<Preferences> {
    return invoke<Preferences>('update_preferences', { patch })
  }

  async exportChannelMarkdown(
    channelId: number,
    channelName: string
  ): Promise<ExportResult | null> {
    if (isMobileUserAgent()) {
      const notes = await this.listNotes(channelId)
      const md = `# #${channelName}\n\n${notes.map((n) => `### ${n.timestamp}\n\n${n.content}\n`).join('\n')}`
      await shareOrDownloadMarkdown(`${channelName}.md`, md)
      return {
        path: `${channelName}.md`,
        noteCount: notes.length,
        fileCount: 1,
        attachmentCount: notes.reduce((acc, n) => acc + n.attachments.length, 0)
      }
    }
    const destFile = await save({
      title: `Export #${channelName} as Markdown`,
      defaultPath: `${channelName}.md`,
      filters: [{ name: 'Markdown', extensions: ['md'] }]
    })
    if (!destFile) return null
    return invoke<ExportResult>('export_channel_markdown', { channelId, destFile })
  }

  async exportWorkspaceMarkdown(
    workspaceId: number,
    workspaceName: string
  ): Promise<ExportResult | null> {
    if (isMobileUserAgent()) {
      const channels = await this.listChannels(workspaceId)
      const sections: string[] = []
      let totalNotes = 0
      for (const ch of channels) {
        const notes = await this.listNotes(ch.id)
        totalNotes += notes.length
        sections.push(
          `# ${workspaceName} / #${ch.name}\n\n${notes.map((n) => `### ${n.timestamp}\n\n${n.content}\n`).join('\n')}`
        )
      }
      const slug = workspaceName.toLowerCase().replace(/\s+/g, '-') || 'workspace'
      await shareOrDownloadMarkdown(`${slug}.md`, sections.join('\n---\n\n'))
      return {
        path: `${slug}.md`,
        noteCount: totalNotes,
        fileCount: channels.length,
        attachmentCount: 0
      }
    }
    const destDir = await open({
      title: `Choose Folder to Export "${workspaceName}"`,
      directory: true,
      multiple: false
    })
    if (!destDir || Array.isArray(destDir)) return null
    return invoke<ExportResult>('export_workspace_markdown', { workspaceId, destDir })
  }

  openExternalUrl(url: string): Promise<void> {
    return invoke<void>('open_external_url', { url })
  }

  openManagedMedia(attachment: Attachment): Promise<void> {
    return invoke<void>('open_managed_media', { storedName: attachment.storedName })
  }

  async onQuickCapture(handler: () => void): Promise<() => void> {
    const unlisten: UnlistenFn = await listen('noteroihan://quick-capture', () => handler())
    return unlisten
  }
}

/**
 * Lazy proxy for non-Tauri browser preview so the 400-line demo adapter is code-split
 * into its own async chunk and never parsed or loaded inside the desktop Tauri binary.
 */
function createLazyMemoryProxy(): VaultClient {
  let instancePromise: Promise<VaultClient> | null = null
  const getInstance = (): Promise<VaultClient> => {
    if (!instancePromise) {
      instancePromise = import('./memoryVaultAdapter').then(
        ({ MemoryVaultAdapter }) => new MemoryVaultAdapter({ seed: true })
      )
    }
    return instancePromise
  }

  return {
    isDesktop: false,
    bootstrap: () => getInstance().then((c) => c.bootstrap()),
    listWorkspaces: () => getInstance().then((c) => c.listWorkspaces()),
    createWorkspace: (name) => getInstance().then((c) => c.createWorkspace(name)),
    updateWorkspace: (id, name, removeIcon) =>
      getInstance().then((c) => c.updateWorkspace(id, name, removeIcon)),
    pickAndSetWorkspaceIcon: (id) => getInstance().then((c) => c.pickAndSetWorkspaceIcon(id)),
    deleteWorkspace: (id) => getInstance().then((c) => c.deleteWorkspace(id)),
    listChannels: (wsId) => getInstance().then((c) => c.listChannels(wsId)),
    listAllChannels: () => getInstance().then((c) => c.listAllChannels()),
    createChannel: (wsId, name) => getInstance().then((c) => c.createChannel(wsId, name)),
    updateChannel: (id, name) => getInstance().then((c) => c.updateChannel(id, name)),
    deleteChannel: (id) => getInstance().then((c) => c.deleteChannel(id)),
    listNotes: (chId) => getInstance().then((c) => c.listNotes(chId)),
    createNote: (chId, content, attIds) =>
      getInstance().then((c) => c.createNote(chId, content, attIds)),
    updateNote: (id, content) => getInstance().then((c) => c.updateNote(id, content)),
    togglePinNote: (id, pinned) => getInstance().then((c) => c.togglePinNote(id, pinned)),
    deleteNote: (id) => getInstance().then((c) => c.deleteNote(id)),
    pickAndStageFiles: () => getInstance().then((c) => c.pickAndStageFiles()),
    stageAttachmentPaths: (paths) => getInstance().then((c) => c.stageAttachmentPaths(paths)),
    stageAttachmentBytes: (bytes, name, mime) =>
      getInstance().then((c) => c.stageAttachmentBytes(bytes, name, mime)),
    pasteClipboardImage: () => getInstance().then((c) => c.pasteClipboardImage()),
    discardAttachment: (attId) => getInstance().then((c) => c.discardAttachment(attId)),
    onNativeFileDrop: (handlers) => getInstance().then((c) => c.onNativeFileDrop(handlers)),
    searchNotes: (q, chId, limit) => getInstance().then((c) => c.searchNotes(q, chId, limit)),
    getPreferences: () => getInstance().then((c) => c.getPreferences()),
    updatePreferences: (patch) => getInstance().then((c) => c.updatePreferences(patch)),
    exportChannelMarkdown: (chId, name) =>
      getInstance().then((c) => c.exportChannelMarkdown(chId, name)),
    exportWorkspaceMarkdown: (wsId, name) =>
      getInstance().then((c) => c.exportWorkspaceMarkdown(wsId, name)),
    openExternalUrl: (url) => getInstance().then((c) => c.openExternalUrl(url)),
    openManagedMedia: (att) => getInstance().then((c) => c.openManagedMedia(att)),
    onQuickCapture: (handler) => getInstance().then((c) => c.onQuickCapture(handler))
  }
}

let activeClient: VaultClient | null = null

export function getVaultClient(): VaultClient {
  if (!activeClient) {
    activeClient = isTauriRuntime() ? new TauriVaultAdapter() : createLazyMemoryProxy()
  }
  return activeClient
}

export function setVaultClientForTests(client: VaultClient | null): void {
  activeClient = client
}
