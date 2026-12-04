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
import type { VaultClient } from './vaultClient'

const SAMPLE_DIAGRAM_SVG =
  'data:image/svg+xml;charset=utf-8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="400" viewBox="0 0 720 400">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#171b24"/>
          <stop offset="100%" stop-color="#222a3a"/>
        </linearGradient>
      </defs>
      <rect width="720" height="400" rx="16" fill="url(#bg)"/>
      <rect x="44" y="64" width="180" height="96" rx="12" fill="#2a3245" stroke="#5b6cf9" stroke-width="2"/>
      <text x="134" y="106" fill="#eceff4" font-family="system-ui,sans-serif" font-size="16" font-weight="600" text-anchor="middle">React 19 UI</text>
      <text x="134" y="130" fill="#9ea8ba" font-family="system-ui,sans-serif" font-size="12" text-anchor="middle">Zustand + Tailwind v4</text>
      <rect x="272" y="64" width="176" height="96" rx="12" fill="#2a3245" stroke="#34c77b" stroke-width="2"/>
      <text x="360" y="106" fill="#eceff4" font-family="system-ui,sans-serif" font-size="16" font-weight="600" text-anchor="middle">Rust VaultStore</text>
      <text x="360" y="130" fill="#9ea8ba" font-family="system-ui,sans-serif" font-size="12" text-anchor="middle">SQLite WAL + FTS5</text>
      <rect x="496" y="64" width="180" height="96" rx="12" fill="#2a3245" stroke="#e8b339" stroke-width="2"/>
      <text x="586" y="106" fill="#eceff4" font-family="system-ui,sans-serif" font-size="16" font-weight="600" text-anchor="middle">MediaVault</text>
      <text x="586" y="130" fill="#9ea8ba" font-family="system-ui,sans-serif" font-size="12" text-anchor="middle">nmedia:// + SHA256 GC</text>
      <path d="M224 112 L272 112 M448 112 L496 112" stroke="#8d97a9" stroke-width="2.5"/>
      <rect x="44" y="216" width="632" height="124" rx="12" fill="#12151d" stroke="#2d3446"/>
      <text x="72" y="254" fill="#5b6cf9" font-family="monospace" font-size="14">PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;</text>
      <text x="72" y="286" fill="#b7c0cf" font-family="monospace" font-size="13">CREATE VIRTUAL TABLE notes_fts USING fts5(content, tokenize='unicode61');</text>
      <text x="72" y="316" fill="#34c77b" font-family="monospace" font-size="13">✓ Zero-data-loss migration from legacy noteroihan.db</text>
    </svg>`
  )

function triggerBrowserDownload(filename: string, content: string): void {
  if (typeof document === 'undefined' || typeof URL.createObjectURL !== 'function') return
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

/**
 * In-memory adapter used in Vitest suites and standard browser preview
 * (lazy-loaded only outside Tauri so it stays completely out of the main desktop bundle).
 */
export class MemoryVaultAdapter implements VaultClient {
  readonly isDesktop = false
  private nextWsId = 4
  private nextChId = 7
  private nextNoteId = 10
  private workspaces: Workspace[]
  private channels: Channel[]
  private notes: Note[]
  private staged = new Map<string, Attachment>()
  private preferences: Preferences

  constructor(options?: { seed?: boolean }) {
    const shouldSeed = options?.seed ?? true
    this.preferences = {
      theme: 'dark',
      fontSize: '15px',
      accentColor: '#5b6cf9',
      userStatus: 'Online',
      minimizeToTray: true,
      lastWorkspaceId: 1,
      lastChannelId: 1
    }

    if (!shouldSeed) {
      this.workspaces = [
        {
          id: 1,
          name: 'Home',
          iconAttachmentId: null,
          iconUrl: null,
          position: 1,
          createdAt: new Date().toISOString()
        }
      ]
      this.channels = [
        {
          id: 1,
          workspaceId: 1,
          name: 'general',
          channelType: 'text',
          position: 1,
          createdAt: new Date().toISOString(),
          noteCount: 0
        }
      ]
      this.notes = []
      return
    }

    const now = Date.now()
    const isoOffset = (minsAgo: number): string => new Date(now - minsAgo * 60_000).toISOString()

    this.workspaces = [
      {
        id: 1,
        name: 'Home',
        iconAttachmentId: null,
        iconUrl: null,
        position: 1,
        createdAt: isoOffset(4320)
      },
      {
        id: 2,
        name: 'Engineering',
        iconAttachmentId: null,
        iconUrl: null,
        position: 2,
        createdAt: isoOffset(2880)
      },
      {
        id: 3,
        name: 'Reading List',
        iconAttachmentId: null,
        iconUrl: null,
        position: 3,
        createdAt: isoOffset(1440)
      }
    ]

    this.channels = [
      {
        id: 1,
        workspaceId: 1,
        name: 'daily-scratch',
        channelType: 'text',
        position: 1,
        createdAt: isoOffset(4320),
        noteCount: 4
      },
      {
        id: 2,
        workspaceId: 1,
        name: 'quick-links',
        channelType: 'text',
        position: 2,
        createdAt: isoOffset(4200),
        noteCount: 1
      },
      {
        id: 3,
        workspaceId: 2,
        name: 'rust-backend',
        channelType: 'text',
        position: 1,
        createdAt: isoOffset(2880),
        noteCount: 2
      },
      {
        id: 4,
        workspaceId: 2,
        name: 'release-checklist',
        channelType: 'text',
        position: 2,
        createdAt: isoOffset(2800),
        noteCount: 1
      },
      {
        id: 5,
        workspaceId: 3,
        name: 'articles',
        channelType: 'text',
        position: 1,
        createdAt: isoOffset(1440),
        noteCount: 1
      }
    ]

    this.notes = [
      {
        id: 1,
        channelId: 1,
        content:
          '**Noteroihan v2 Architecture Notes**\n- Rust + Tauri v2 backend with `rusqlite` in WAL mode\n- Content-addressed `MediaVault` with automatic orphan cleanup\n- [x] Safe copy migration of legacy `noteroihan.db`\n- [x] Full-text search via SQLite FTS5 (`Ctrl+K`)',
        timestamp: isoOffset(1520),
        updatedAt: null,
        isEdited: false,
        isPinned: true,
        attachments: [
          {
            id: 'att-sample-diagram',
            noteId: 1,
            originalName: 'vault-architecture.svg',
            storedName: 'vault-architecture.svg',
            mimeType: 'image/svg+xml',
            sizeBytes: 1842,
            mediaUrl: SAMPLE_DIAGRAM_SVG,
            createdAt: isoOffset(1520)
          }
        ]
      },
      {
        id: 2,
        channelId: 1,
        content:
          "Useful SQLite snippet for inspecting active tables:\n```sql\nPRAGMA journal_mode = WAL;\nSELECT name, tbl_name FROM sqlite_master WHERE type = 'index';\n```",
        timestamp: isoOffset(48),
        updatedAt: null,
        isEdited: false,
        isPinned: false,
        attachments: []
      },
      {
        id: 3,
        channelId: 1,
        content:
          'Back-to-back thoughts posted within 5 minutes collapse cleanly without repeating headers — keeps scanning fast.',
        timestamp: isoOffset(46),
        updatedAt: null,
        isEdited: false,
        isPinned: false,
        attachments: []
      },
      {
        id: 4,
        channelId: 1,
        content:
          'Press `Shift+Enter` for multiline notes, `Ctrl+V` to stage clipboard screenshots, or `Ctrl+K` to jump across workspaces. Docs: https://v2.tauri.app',
        timestamp: isoOffset(14),
        updatedAt: isoOffset(12),
        isEdited: true,
        isPinned: false,
        attachments: [
          {
            id: 'att-sample-spec',
            noteId: 4,
            originalName: 'migration-checklist.pdf',
            storedName: 'migration-checklist.pdf',
            mimeType: 'application/pdf',
            sizeBytes: 248320,
            mediaUrl: '',
            createdAt: isoOffset(14)
          }
        ]
      },
      {
        id: 5,
        channelId: 2,
        content:
          '> Good notes disappear until the exact second you search for them.\n\nReference: [SQLite FTS5 Docs](https://www.sqlite.org/fts5.html)',
        timestamp: isoOffset(120),
        updatedAt: null,
        isEdited: false,
        isPinned: false,
        attachments: []
      },
      {
        id: 6,
        channelId: 3,
        content:
          '```rust\npub fn resolve_safe_path(&self, stored_name: &str) -> AppResult<PathBuf> {\n    // Canonicalized containment check inside <appData>/media\n}\n```',
        timestamp: isoOffset(300),
        updatedAt: null,
        isEdited: false,
        isPinned: true,
        attachments: []
      },
      {
        id: 7,
        channelId: 3,
        content: 'Benchmark cold startup vs Electron: ~300ms launch, ~82 MB active RAM.',
        timestamp: isoOffset(298),
        updatedAt: null,
        isEdited: false,
        isPinned: false,
        attachments: []
      },
      {
        id: 8,
        channelId: 4,
        content:
          '- [x] Run `cargo test` for migrations & FTS5\n- [x] Verify responsive drawer at 390px and 520px\n- [x] Ship 3.25 MiB Windows NSIS installer',
        timestamp: isoOffset(90),
        updatedAt: null,
        isEdited: false,
        isPinned: false,
        attachments: []
      },
      {
        id: 9,
        channelId: 5,
        content: 'Local-first software: You own your data, in spite of the cloud.',
        timestamp: isoOffset(600),
        updatedAt: null,
        isEdited: false,
        isPinned: false,
        attachments: []
      }
    ]
  }

  async bootstrap(): Promise<BootstrapPayload> {
    return {
      workspaces: this.workspaces.map((w) => ({ ...w })),
      preferences: { ...this.preferences },
      migratedFromLegacy: false
    }
  }

  async listWorkspaces(): Promise<Workspace[]> {
    return this.workspaces.map((w) => ({ ...w }))
  }

  async createWorkspace(name: string): Promise<Workspace> {
    const trimmed = name.trim()
    if (!trimmed) throw new Error('Workspace name cannot be empty')
    const ws: Workspace = {
      id: this.nextWsId++,
      name: trimmed,
      iconAttachmentId: null,
      iconUrl: null,
      position: this.workspaces.length + 1,
      createdAt: new Date().toISOString()
    }
    this.workspaces.push(ws)
    return { ...ws }
  }

  async updateWorkspace(id: number, name: string, removeIcon = false): Promise<Workspace> {
    const trimmed = name.trim()
    if (!trimmed) throw new Error('Workspace name cannot be empty')
    const ws = this.workspaces.find((w) => w.id === id)
    if (!ws) throw new Error(`Workspace ${id} not found`)
    ws.name = trimmed
    if (removeIcon) {
      ws.iconAttachmentId = null
      ws.iconUrl = null
    }
    return { ...ws }
  }

  async pickAndSetWorkspaceIcon(id: number): Promise<Workspace | null> {
    const ws = this.workspaces.find((w) => w.id === id)
    if (!ws) return null
    ws.iconAttachmentId = 'preview-icon.svg'
    ws.iconUrl = SAMPLE_DIAGRAM_SVG
    return { ...ws }
  }

  async deleteWorkspace(id: number): Promise<number> {
    const chIds = new Set(this.channels.filter((c) => c.workspaceId === id).map((c) => c.id))
    this.notes = this.notes.filter((n) => !chIds.has(n.channelId))
    this.channels = this.channels.filter((c) => c.workspaceId !== id)
    this.workspaces = this.workspaces.filter((w) => w.id !== id)
    return 0
  }

  async listChannels(workspaceId: number): Promise<Channel[]> {
    return this.channels
      .filter((c) => c.workspaceId === workspaceId)
      .map((c) => ({
        ...c,
        noteCount: this.notes.filter((n) => n.channelId === c.id).length
      }))
  }

  async listAllChannels(): Promise<Channel[]> {
    return this.channels.map((c) => ({
      ...c,
      noteCount: this.notes.filter((n) => n.channelId === c.id).length
    }))
  }

  async createChannel(workspaceId: number, name: string): Promise<Channel> {
    const formatted = name.trim().toLowerCase().split(/\s+/).join('-')
    if (!formatted) throw new Error('Channel name cannot be empty')
    const ch: Channel = {
      id: this.nextChId++,
      workspaceId,
      name: formatted,
      channelType: 'text',
      position: this.channels.length + 1,
      createdAt: new Date().toISOString(),
      noteCount: 0
    }
    this.channels.push(ch)
    return { ...ch }
  }

  async updateChannel(id: number, name: string): Promise<Channel> {
    const formatted = name.trim().toLowerCase().split(/\s+/).join('-')
    if (!formatted) throw new Error('Channel name cannot be empty')
    const ch = this.channels.find((c) => c.id === id)
    if (!ch) throw new Error(`Channel ${id} not found`)
    ch.name = formatted
    return { ...ch, noteCount: this.notes.filter((n) => n.channelId === id).length }
  }

  async deleteChannel(id: number): Promise<number> {
    this.notes = this.notes.filter((n) => n.channelId !== id)
    this.channels = this.channels.filter((c) => c.id !== id)
    return 0
  }

  async listNotes(channelId: number): Promise<Note[]> {
    return this.notes
      .filter((n) => n.channelId === channelId)
      .map((n) => ({ ...n, attachments: n.attachments.map((a) => ({ ...a })) }))
  }

  async createNote(channelId: number, content: string, attachmentIds: string[]): Promise<Note> {
    const clean = content.trimEnd()
    if (!clean.trim() && attachmentIds.length === 0) {
      throw new Error('Note must contain text or at least one attachment')
    }
    const id = this.nextNoteId++
    const attached: Attachment[] = []
    for (const attId of attachmentIds) {
      const found = this.staged.get(attId)
      if (found) {
        attached.push({ ...found, noteId: id })
        this.staged.delete(attId)
      }
    }
    const note: Note = {
      id,
      channelId,
      content: clean,
      timestamp: new Date().toISOString(),
      updatedAt: null,
      isEdited: false,
      isPinned: false,
      attachments: attached
    }
    this.notes.push(note)
    return { ...note }
  }

  async updateNote(id: number, content: string): Promise<Note> {
    const note = this.notes.find((n) => n.id === id)
    if (!note) throw new Error(`Note ${id} not found`)
    const clean = content.trimEnd()
    if (!clean.trim() && note.attachments.length === 0) {
      throw new Error('Note cannot be empty without attachments')
    }
    note.content = clean
    note.isEdited = true
    note.updatedAt = new Date().toISOString()
    return { ...note }
  }

  async togglePinNote(id: number, pinned: boolean): Promise<Note> {
    const note = this.notes.find((n) => n.id === id)
    if (!note) throw new Error(`Note ${id} not found`)
    note.isPinned = pinned
    return { ...note }
  }

  async deleteNote(id: number): Promise<number> {
    this.notes = this.notes.filter((n) => n.id !== id)
    return 0
  }

  async pickAndStageFiles(): Promise<Attachment[]> {
    return [
      await this.stageAttachmentBytes(
        new TextEncoder().encode('preview'),
        'attached-diagram.svg',
        'image/svg+xml'
      )
    ]
  }

  async stageAttachmentPaths(_paths: string[]): Promise<Attachment[]> {
    return []
  }

  async onNativeFileDrop(_handlers: {
    onEnter: () => void
    onLeave: () => void
    onDrop: (paths: string[]) => void
  }): Promise<() => void> {
    return () => {}
  }

  async stageAttachmentBytes(
    bytes: Uint8Array,
    originalName: string,
    mimeType = 'application/octet-stream'
  ): Promise<Attachment> {
    const id = `mem-att-${Math.random().toString(36).slice(2, 10)}`
    let mediaUrl = ''
    if (mimeType.startsWith('image/')) {
      if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        const blob = new Blob([bytes.buffer as ArrayBuffer], { type: mimeType })
        mediaUrl = URL.createObjectURL(blob)
      } else {
        mediaUrl = SAMPLE_DIAGRAM_SVG
      }
    }
    const att: Attachment = {
      id,
      noteId: null,
      originalName,
      storedName: `${id}-${originalName}`,
      mimeType,
      sizeBytes: bytes.byteLength,
      mediaUrl,
      createdAt: new Date().toISOString()
    }
    this.staged.set(id, att)
    return { ...att }
  }

  async pasteClipboardImage(): Promise<Attachment | null> {
    return null
  }

  async discardAttachment(attachmentId: string): Promise<void> {
    this.staged.delete(attachmentId)
  }

  async searchNotes(query: string, channelId?: number | null, limit = 50): Promise<SearchResult[]> {
    const q = query.trim().toLowerCase()
    if (!q) return []
    const wsMap = new Map(this.workspaces.map((w) => [w.id, w.name]))
    const chMap = new Map(this.channels.map((c) => [c.id, c]))

    return this.notes
      .filter((n) => {
        if (channelId != null && n.channelId !== channelId) return false
        return n.content.toLowerCase().includes(q)
      })
      .slice(0, limit)
      .map((n) => {
        const ch = chMap.get(n.channelId)
        return {
          noteId: n.id,
          channelId: n.channelId,
          channelName: ch?.name ?? 'general',
          workspaceId: ch?.workspaceId ?? 1,
          workspaceName: wsMap.get(ch?.workspaceId ?? 1) ?? 'Home',
          content: n.content,
          timestamp: n.timestamp,
          isPinned: n.isPinned
        }
      })
  }

  async getPreferences(): Promise<Preferences> {
    return { ...this.preferences }
  }

  async updatePreferences(patch: Partial<Preferences>): Promise<Preferences> {
    this.preferences = { ...this.preferences, ...patch }
    return { ...this.preferences }
  }

  async exportChannelMarkdown(
    channelId: number,
    channelName: string
  ): Promise<ExportResult | null> {
    const notes = this.notes.filter((n) => n.channelId === channelId)
    const md = `# #${channelName}\n\n${notes.map((n) => `### ${n.timestamp}\n\n${n.content}\n`).join('\n')}`
    triggerBrowserDownload(`${channelName}.md`, md)
    return {
      path: `${channelName}.md`,
      noteCount: notes.length,
      fileCount: 1,
      attachmentCount: notes.reduce((acc, n) => acc + n.attachments.length, 0)
    }
  }

  async exportWorkspaceMarkdown(
    workspaceId: number,
    workspaceName: string
  ): Promise<ExportResult | null> {
    const chs = this.channels.filter((c) => c.workspaceId === workspaceId)
    const md = chs
      .map((ch) => {
        const notes = this.notes.filter((n) => n.channelId === ch.id)
        return `# ${workspaceName} / #${ch.name}\n\n${notes.map((n) => `### ${n.timestamp}\n\n${n.content}\n`).join('\n')}`
      })
      .join('\n---\n\n')
    const fileName = `${workspaceName.toLowerCase().replace(/\s+/g, '-')}.md`
    triggerBrowserDownload(fileName, md)
    return {
      path: fileName,
      noteCount: chs.reduce(
        (acc, ch) => acc + this.notes.filter((n) => n.channelId === ch.id).length,
        0
      ),
      fileCount: chs.length,
      attachmentCount: 0
    }
  }

  async openExternalUrl(url: string): Promise<void> {
    if (typeof window !== 'undefined') {
      window.open(url, '_blank', 'noopener,noreferrer')
    }
  }

  async openManagedMedia(attachment: Attachment): Promise<void> {
    if (typeof window !== 'undefined' && attachment.mediaUrl) {
      window.open(attachment.mediaUrl, '_blank', 'noopener,noreferrer')
    }
  }

  async onQuickCapture(_handler: () => void): Promise<() => void> {
    return () => {}
  }
}
