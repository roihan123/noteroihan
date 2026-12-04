import { create } from 'zustand'
import type {
  Attachment,
  Channel,
  Note,
  Preferences,
  SearchResult,
  ThemeMode,
  ToastItem,
  UserStatus,
  Workspace
} from '@/shared/types'
import { getVaultClient } from '@/shared/vaultClient'
import { getContrastForeground } from '@/utils/color'

const DEFAULT_PREFS: Preferences = {
  theme: 'dark',
  fontSize: '15px',
  accentColor: '#5b6cf9',
  userStatus: 'Online',
  minimizeToTray: true,
  lastWorkspaceId: null,
  lastChannelId: null
}

let channelSeq = 0
let notesSeq = 0

export interface VaultState {
  initialized: boolean
  loadingBootstrap: boolean
  loadingChannels: boolean
  loadingNotes: boolean

  workspaces: Workspace[]
  channels: Channel[]
  allChannels: Channel[]
  notes: Note[]

  activeWorkspaceId: number | null
  activeChannelId: number | null

  draftsByChannel: Record<number, string>
  stagedByChannel: Record<number, Attachment[]>

  channelSearchQuery: string
  showPinnedOnly: boolean
  highlightedNoteId: number | null

  preferences: Preferences
  migratedFromLegacy: boolean

  desktopSidebarOpen: boolean
  mobileDrawerOpen: boolean
  isSettingsOpen: boolean
  isQuickSwitcherOpen: boolean
  lightboxAttachment: Attachment | null
  toasts: ToastItem[]

  // Lifecycle & navigation
  initialize: () => Promise<void>
  selectWorkspace: (workspaceId: number, preferredChannelId?: number | null) => Promise<void>
  selectChannel: (channelId: number | null) => Promise<void>
  jumpToSearchResult: (result: SearchResult) => Promise<void>

  // Workspace CRUD
  createWorkspace: (name: string) => Promise<Workspace | null>
  updateWorkspace: (id: number, name: string, removeIcon?: boolean) => Promise<void>
  pickWorkspaceIcon: (id: number) => Promise<void>
  deleteWorkspace: (id: number) => Promise<void>

  // Channel CRUD
  createChannel: (name: string) => Promise<Channel | null>
  updateChannel: (id: number, name: string) => Promise<void>
  deleteChannel: (id: number) => Promise<void>

  // Note & attachment flows
  setDraft: (channelId: number, text: string) => void
  stageFilesFromDialog: () => Promise<void>
  stageFilePaths: (paths: string[]) => Promise<void>
  stageBytes: (bytes: Uint8Array, name: string, mime?: string) => Promise<void>
  pasteClipboardImage: () => Promise<boolean>
  removeStagedAttachment: (channelId: number, attachmentId: string) => Promise<void>
  sendNote: () => Promise<void>
  editNote: (id: number, content: string) => Promise<void>
  togglePinNote: (id: number) => Promise<void>
  deleteNote: (id: number) => Promise<void>

  // Search, Export & Preferences
  setChannelSearchQuery: (query: string) => void
  setShowPinnedOnly: (show: boolean) => void
  clearHighlightedNote: () => void
  searchGlobal: (query: string) => Promise<SearchResult[]>
  refreshAllChannels: () => Promise<void>
  exportActiveChannel: () => Promise<void>
  exportWorkspace: (workspaceId: number) => Promise<void>
  updatePreference: <K extends keyof Preferences>(key: K, value: Preferences[K]) => Promise<void>

  // UI toggles
  toggleDesktopSidebar: () => void
  setMobileDrawerOpen: (open: boolean) => void
  setSettingsOpen: (open: boolean) => void
  setQuickSwitcherOpen: (open: boolean) => void
  setLightboxAttachment: (attachment: Attachment | null) => void
  pushToast: (kind: ToastItem['kind'], message: string) => void
  dismissToast: (id: string) => void
}

interface AndroidThemeBridge {
  setSystemBars?: (bgHex: string, isLight: boolean) => void
}

const THEME_BAR_COLORS: Record<ThemeMode, { bg: string; isLight: boolean }> = {
  dark: { bg: '#1c1f26', isLight: false },
  black: { bg: '#000000', isLight: false },
  light: { bg: '#fafaf7', isLight: true }
}

export function applyPreferencesToDocument(prefs: Preferences): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  root.dataset.theme = prefs.theme
  root.style.setProperty('--accent', prefs.accentColor)
  root.style.setProperty('--accent-fg', getContrastForeground(prefs.accentColor))
  root.style.setProperty('--note-font-size', prefs.fontSize)

  const bar = THEME_BAR_COLORS[prefs.theme] ?? THEME_BAR_COLORS.dark
  let metaTheme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (!metaTheme) {
    metaTheme = document.createElement('meta')
    metaTheme.name = 'theme-color'
    document.head.appendChild(metaTheme)
  }
  metaTheme.content = bar.bg

  if (typeof window !== 'undefined') {
    const bridge = (window as unknown as { NoteroihanAndroid?: AndroidThemeBridge })
      .NoteroihanAndroid
    bridge?.setSystemBars?.(bar.bg, bar.isLight)
  }
}

function errorMessage(err: unknown, fallback: string): string {
  if (typeof err === 'string' && err.trim()) return err
  if (err instanceof Error && err.message) return err.message
  return fallback
}

export const useVaultStore = create<VaultState>((set, get) => ({
  initialized: false,
  loadingBootstrap: false,
  loadingChannels: false,
  loadingNotes: false,

  workspaces: [],
  channels: [],
  allChannels: [],
  notes: [],

  activeWorkspaceId: null,
  activeChannelId: null,

  draftsByChannel: {},
  stagedByChannel: {},

  channelSearchQuery: '',
  showPinnedOnly: false,
  highlightedNoteId: null,

  preferences: DEFAULT_PREFS,
  migratedFromLegacy: false,

  desktopSidebarOpen: true,
  mobileDrawerOpen: false,
  isSettingsOpen: false,
  isQuickSwitcherOpen: false,
  lightboxAttachment: null,
  toasts: [],

  initialize: async () => {
    if (get().loadingBootstrap) return
    set({ loadingBootstrap: true })
    const client = getVaultClient()
    try {
      const payload = await client.bootstrap()
      const normalizedPrefs: Preferences = {
        ...DEFAULT_PREFS,
        ...payload.preferences,
        theme: (['dark', 'black', 'light'].includes(payload.preferences.theme)
          ? payload.preferences.theme
          : 'dark') as ThemeMode,
        userStatus: (['Online', 'Idle', 'Do Not Disturb'].includes(payload.preferences.userStatus)
          ? payload.preferences.userStatus
          : 'Online') as UserStatus
      }
      applyPreferencesToDocument(normalizedPrefs)

      const allChannels = await client.listAllChannels()
      set({
        workspaces: payload.workspaces,
        allChannels,
        preferences: normalizedPrefs,
        migratedFromLegacy: payload.migratedFromLegacy,
        initialized: true,
        loadingBootstrap: false
      })

      if (payload.migratedFromLegacy) {
        get().pushToast(
          'success',
          'Imported a safe copy of your legacy Noteroihan notes and images.'
        )
      }

      const initialWorkspace =
        payload.workspaces.find((w) => w.id === normalizedPrefs.lastWorkspaceId) ??
        payload.workspaces[0]

      if (initialWorkspace) {
        await get().selectWorkspace(initialWorkspace.id, normalizedPrefs.lastChannelId)
      }
    } catch (err) {
      set({ loadingBootstrap: false, initialized: true })
      get().pushToast('error', errorMessage(err, 'Failed to load your vault'))
    }
  },

  selectWorkspace: async (workspaceId, preferredChannelId = null) => {
    const client = getVaultClient()
    const seq = ++channelSeq
    set({
      activeWorkspaceId: workspaceId,
      loadingChannels: true,
      channelSearchQuery: '',
      showPinnedOnly: false
    })

    try {
      const channels = await client.listChannels(workspaceId)
      if (seq !== channelSeq) return // stale fetch ignored

      set({ channels, loadingChannels: false })
      void client.updatePreferences({ lastWorkspaceId: workspaceId }).catch(() => {})

      const nextChannel =
        (preferredChannelId != null
          ? channels.find((c) => c.id === preferredChannelId)
          : undefined) ?? channels[0]

      if (nextChannel) {
        await get().selectChannel(nextChannel.id)
      } else {
        notesSeq += 1
        set({ activeChannelId: null, notes: [], loadingNotes: false })
      }
    } catch (err) {
      if (seq !== channelSeq) return
      set({ loadingChannels: false })
      get().pushToast('error', errorMessage(err, 'Failed to load channels'))
    }
  },

  selectChannel: async (channelId) => {
    const client = getVaultClient()
    const seq = ++notesSeq
    set({
      activeChannelId: channelId,
      channelSearchQuery: '',
      showPinnedOnly: false,
      mobileDrawerOpen: false
    })

    if (channelId == null) {
      set({ notes: [], loadingNotes: false })
      return
    }

    set({ loadingNotes: true })
    try {
      const notes = await client.listNotes(channelId)
      if (seq !== notesSeq) return
      set({ notes, loadingNotes: false })
      void client.updatePreferences({ lastChannelId: channelId }).catch(() => {})
    } catch (err) {
      if (seq !== notesSeq) return
      set({ loadingNotes: false })
      get().pushToast('error', errorMessage(err, 'Failed to load notes'))
    }
  },

  jumpToSearchResult: async (result) => {
    const { activeWorkspaceId, activeChannelId } = get()
    set({
      isQuickSwitcherOpen: false,
      channelSearchQuery: '',
      showPinnedOnly: false
    })
    if (activeWorkspaceId !== result.workspaceId) {
      await get().selectWorkspace(result.workspaceId, result.channelId)
    } else if (activeChannelId !== result.channelId) {
      await get().selectChannel(result.channelId)
    }
    set({ highlightedNoteId: result.noteId })
  },

  createWorkspace: async (name) => {
    const client = getVaultClient()
    try {
      const created = await client.createWorkspace(name)
      const defaultChannel = await client.createChannel(created.id, 'general')
      set((state) => ({
        workspaces: [...state.workspaces, created],
        allChannels: [...state.allChannels, defaultChannel]
      }))
      await get().selectWorkspace(created.id, defaultChannel.id)
      get().pushToast('success', `Created workspace "${created.name}"`)
      return created
    } catch (err) {
      get().pushToast('error', errorMessage(err, 'Could not create workspace'))
      return null
    }
  },

  updateWorkspace: async (id, name, removeIcon = false) => {
    const client = getVaultClient()
    try {
      const updated = await client.updateWorkspace(id, name, removeIcon)
      set((state) => ({
        workspaces: state.workspaces.map((w) => (w.id === id ? updated : w))
      }))
      get().pushToast('success', `Saved workspace "${updated.name}"`)
    } catch (err) {
      get().pushToast('error', errorMessage(err, 'Could not update workspace'))
    }
  },

  pickWorkspaceIcon: async (id) => {
    const client = getVaultClient()
    try {
      const updated = await client.pickAndSetWorkspaceIcon(id)
      if (!updated) return
      set((state) => ({
        workspaces: state.workspaces.map((w) => (w.id === id ? updated : w))
      }))
      get().pushToast('success', 'Updated workspace icon')
    } catch (err) {
      get().pushToast('error', errorMessage(err, 'Could not update workspace icon'))
    }
  },

  deleteWorkspace: async (id) => {
    const client = getVaultClient()
    const prev = get().workspaces
    const remaining = prev.filter((w) => w.id !== id)
    try {
      await client.deleteWorkspace(id)
      set((state) => ({
        workspaces: remaining,
        allChannels: state.allChannels.filter((c) => c.workspaceId !== id)
      }))

      if (get().activeWorkspaceId === id) {
        const nextWs = remaining[0]
        if (nextWs) {
          await get().selectWorkspace(nextWs.id)
        } else {
          set({
            activeWorkspaceId: null,
            activeChannelId: null,
            channels: [],
            notes: []
          })
        }
      }
      get().pushToast('info', 'Workspace deleted')
    } catch (err) {
      get().pushToast('error', errorMessage(err, 'Could not delete workspace'))
    }
  },

  createChannel: async (name) => {
    const workspaceId = get().activeWorkspaceId
    if (workspaceId == null) return null
    const client = getVaultClient()
    try {
      const created = await client.createChannel(workspaceId, name)
      set((state) => ({
        channels: [...state.channels, created],
        allChannels: [...state.allChannels, created]
      }))
      await get().selectChannel(created.id)
      return created
    } catch (err) {
      get().pushToast('error', errorMessage(err, 'Could not create channel'))
      return null
    }
  },

  updateChannel: async (id, name) => {
    const client = getVaultClient()
    try {
      const updated = await client.updateChannel(id, name)
      set((state) => ({
        channels: state.channels.map((c) => (c.id === id ? updated : c)),
        allChannels: state.allChannels.map((c) => (c.id === id ? updated : c))
      }))
    } catch (err) {
      get().pushToast('error', errorMessage(err, 'Could not rename channel'))
    }
  },

  deleteChannel: async (id) => {
    const client = getVaultClient()
    try {
      await client.deleteChannel(id)
      const remaining = get().channels.filter((c) => c.id !== id)
      set((state) => ({
        channels: remaining,
        allChannels: state.allChannels.filter((c) => c.id !== id)
      }))
      if (get().activeChannelId === id) {
        const nextCh = remaining[0] ?? null
        await get().selectChannel(nextCh?.id ?? null)
      }
      get().pushToast('info', 'Channel deleted')
    } catch (err) {
      get().pushToast('error', errorMessage(err, 'Could not delete channel'))
    }
  },

  setDraft: (channelId, text) => {
    set((state) => ({
      draftsByChannel: { ...state.draftsByChannel, [channelId]: text }
    }))
  },

  stageFilesFromDialog: async () => {
    const channelId = get().activeChannelId
    if (channelId == null) return
    const client = getVaultClient()
    try {
      const added = await client.pickAndStageFiles()
      if (added.length === 0) return
      set((state) => ({
        stagedByChannel: {
          ...state.stagedByChannel,
          [channelId]: [...(state.stagedByChannel[channelId] ?? []), ...added]
        }
      }))
    } catch (err) {
      get().pushToast('error', errorMessage(err, 'Could not attach files'))
    }
  },

  stageFilePaths: async (paths) => {
    const channelId = get().activeChannelId
    if (channelId == null || paths.length === 0) return
    const client = getVaultClient()
    try {
      const added = await client.stageAttachmentPaths(paths)
      if (added.length === 0) return
      set((state) => ({
        stagedByChannel: {
          ...state.stagedByChannel,
          [channelId]: [...(state.stagedByChannel[channelId] ?? []), ...added]
        }
      }))
    } catch (err) {
      get().pushToast('error', errorMessage(err, 'Could not attach dropped files'))
    }
  },

  stageBytes: async (bytes, name, mime) => {
    const channelId = get().activeChannelId
    if (channelId == null) return
    const client = getVaultClient()
    try {
      const added = await client.stageAttachmentBytes(bytes, name, mime)
      set((state) => ({
        stagedByChannel: {
          ...state.stagedByChannel,
          [channelId]: [...(state.stagedByChannel[channelId] ?? []), added]
        }
      }))
    } catch (err) {
      get().pushToast('error', errorMessage(err, 'Could not attach dropped file'))
    }
  },

  pasteClipboardImage: async () => {
    const channelId = get().activeChannelId
    if (channelId == null) return false
    const client = getVaultClient()
    try {
      const added = await client.pasteClipboardImage()
      if (!added) return false
      set((state) => ({
        stagedByChannel: {
          ...state.stagedByChannel,
          [channelId]: [...(state.stagedByChannel[channelId] ?? []), added]
        }
      }))
      return true
    } catch {
      return false
    }
  },

  removeStagedAttachment: async (channelId, attachmentId) => {
    const client = getVaultClient()
    set((state) => ({
      stagedByChannel: {
        ...state.stagedByChannel,
        [channelId]: (state.stagedByChannel[channelId] ?? []).filter((a) => a.id !== attachmentId)
      }
    }))
    try {
      await client.discardAttachment(attachmentId)
    } catch (err) {
      get().pushToast('error', errorMessage(err, 'Could not remove attachment'))
    }
  },

  sendNote: async () => {
    const channelId = get().activeChannelId
    if (channelId == null) return
    const draft = get().draftsByChannel[channelId] ?? ''
    const staged = get().stagedByChannel[channelId] ?? []
    if (!draft.trim() && staged.length === 0) return

    const client = getVaultClient()
    // Clear draft & staged immediately for instant feedback; restore on error
    set((state) => ({
      draftsByChannel: { ...state.draftsByChannel, [channelId]: '' },
      stagedByChannel: { ...state.stagedByChannel, [channelId]: [] }
    }))

    try {
      const created = await client.createNote(
        channelId,
        draft,
        staged.map((a) => a.id)
      )
      set((state) => ({
        notes: state.activeChannelId === channelId ? [...state.notes, created] : state.notes,
        channels: state.channels.map((c) =>
          c.id === channelId ? { ...c, noteCount: c.noteCount + 1 } : c
        ),
        allChannels: state.allChannels.map((c) =>
          c.id === channelId ? { ...c, noteCount: c.noteCount + 1 } : c
        )
      }))
    } catch (err) {
      // Roll back draft & staged attachments so zero user input is lost
      set((state) => ({
        draftsByChannel: { ...state.draftsByChannel, [channelId]: draft },
        stagedByChannel: { ...state.stagedByChannel, [channelId]: staged }
      }))
      get().pushToast('error', errorMessage(err, 'Could not save note'))
    }
  },

  editNote: async (id, content) => {
    const client = getVaultClient()
    const prevNotes = get().notes
    set({
      notes: prevNotes.map((n) =>
        n.id === id ? { ...n, content: content.trimEnd(), isEdited: true } : n
      )
    })
    try {
      const updated = await client.updateNote(id, content)
      set((state) => ({
        notes: state.notes.map((n) => (n.id === id ? updated : n))
      }))
    } catch (err) {
      set({ notes: prevNotes })
      get().pushToast('error', errorMessage(err, 'Could not update note'))
    }
  },

  togglePinNote: async (id) => {
    const target = get().notes.find((n) => n.id === id)
    if (!target) return
    const nextPinned = !target.isPinned
    const prevNotes = get().notes
    set({
      notes: prevNotes.map((n) => (n.id === id ? { ...n, isPinned: nextPinned } : n))
    })
    try {
      const updated = await getVaultClient().togglePinNote(id, nextPinned)
      set((state) => ({
        notes: state.notes.map((n) => (n.id === id ? updated : n))
      }))
      get().pushToast('info', nextPinned ? 'Note pinned' : 'Note unpinned')
    } catch (err) {
      set({ notes: prevNotes })
      get().pushToast('error', errorMessage(err, 'Could not update pin state'))
    }
  },

  deleteNote: async (id) => {
    const prevNotes = get().notes
    const target = prevNotes.find((n) => n.id === id)
    if (!target) return

    set((state) => ({
      notes: state.notes.filter((n) => n.id !== id),
      channels: state.channels.map((c) =>
        c.id === target.channelId ? { ...c, noteCount: Math.max(0, c.noteCount - 1) } : c
      ),
      allChannels: state.allChannels.map((c) =>
        c.id === target.channelId ? { ...c, noteCount: Math.max(0, c.noteCount - 1) } : c
      )
    }))

    try {
      await getVaultClient().deleteNote(id)
    } catch (err) {
      set((state) => ({
        notes: state.activeChannelId === target.channelId ? prevNotes : state.notes,
        channels: state.channels.map((c) =>
          c.id === target.channelId ? { ...c, noteCount: c.noteCount + 1 } : c
        ),
        allChannels: state.allChannels.map((c) =>
          c.id === target.channelId ? { ...c, noteCount: c.noteCount + 1 } : c
        )
      }))
      get().pushToast('error', errorMessage(err, 'Could not delete note'))
    }
  },

  setChannelSearchQuery: (query) => set({ channelSearchQuery: query }),
  setShowPinnedOnly: (show) => set({ showPinnedOnly: show }),
  clearHighlightedNote: () => set({ highlightedNoteId: null }),

  searchGlobal: async (query) => {
    if (!query.trim()) return []
    try {
      return await getVaultClient().searchNotes(query, null, 40)
    } catch (err) {
      get().pushToast('error', errorMessage(err, 'Search failed'))
      return []
    }
  },

  refreshAllChannels: async () => {
    try {
      const allChannels = await getVaultClient().listAllChannels()
      set({ allChannels })
    } catch {
      // Non-fatal
    }
  },

  exportActiveChannel: async () => {
    const ch = get().channels.find((c) => c.id === get().activeChannelId)
    if (!ch) return
    try {
      const result = await getVaultClient().exportChannelMarkdown(ch.id, ch.name)
      if (!result) return
      get().pushToast('success', `Exported #${ch.name} (${result.noteCount} notes) to Markdown`)
    } catch (err) {
      get().pushToast('error', errorMessage(err, 'Could not export channel'))
    }
  },

  exportWorkspace: async (workspaceId) => {
    const ws = get().workspaces.find((w) => w.id === workspaceId)
    if (!ws) return
    try {
      const result = await getVaultClient().exportWorkspaceMarkdown(ws.id, ws.name)
      if (!result) return
      get().pushToast(
        'success',
        `Exported "${ws.name}" (${result.fileCount} files, ${result.noteCount} notes)`
      )
    } catch (err) {
      get().pushToast('error', errorMessage(err, 'Could not export workspace'))
    }
  },

  updatePreference: async (key, value) => {
    const prev = get().preferences
    const next = { ...prev, [key]: value }
    set({ preferences: next })
    applyPreferencesToDocument(next)

    try {
      const persisted = await getVaultClient().updatePreferences({ [key]: value })
      set({ preferences: persisted })
      applyPreferencesToDocument(persisted)
    } catch (err) {
      set({ preferences: prev })
      applyPreferencesToDocument(prev)
      get().pushToast('error', errorMessage(err, 'Could not save preference'))
    }
  },

  toggleDesktopSidebar: () => set((s) => ({ desktopSidebarOpen: !s.desktopSidebarOpen })),
  setMobileDrawerOpen: (open) => set({ mobileDrawerOpen: open }),
  setSettingsOpen: (open) => set({ isSettingsOpen: open }),
  setQuickSwitcherOpen: (open) => set({ isQuickSwitcherOpen: open }),
  setLightboxAttachment: (attachment) => set({ lightboxAttachment: attachment }),

  pushToast: (kind, message) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    set((state) => ({
      toasts: [...state.toasts.slice(-3), { id, kind, message }]
    }))
    if (typeof document !== 'undefined' && 'ariaNotify' in document) {
      try {
        ;(document as unknown as { ariaNotify: (msg: string) => void }).ariaNotify(message)
      } catch {
        // Ignore browser-specific ariaNotify errors
      }
    }
  },

  dismissToast: (id) => {
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }))
  }
}))
