import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import {
  Command,
  Download,
  Hash,
  Menu,
  PanelLeft,
  Pin,
  Search,
  Sparkles,
  Upload,
  X
} from 'lucide-react'
import type { Channel, Note, Workspace } from '@/shared/types'
import { getVaultClient } from '@/shared/vaultClient'
import { useVaultStore } from '@/store/useVaultStore'
import { groupNotes } from '@/utils/noteGrouping'
import { NoteItem } from './NoteItem'
import { NoteComposer } from './NoteComposer'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'

interface NoteStreamProps {
  activeWorkspace: Workspace | null
  activeChannel: Channel | null
  composerRef: RefObject<HTMLTextAreaElement | null>
}

export function NoteStream({ activeWorkspace, activeChannel, composerRef }: NoteStreamProps) {
  const notes = useVaultStore((s) => s.notes)
  const loadingNotes = useVaultStore((s) => s.loadingNotes)
  const channelSearchQuery = useVaultStore((s) => s.channelSearchQuery)
  const setChannelSearchQuery = useVaultStore((s) => s.setChannelSearchQuery)
  const showPinnedOnly = useVaultStore((s) => s.showPinnedOnly)
  const setShowPinnedOnly = useVaultStore((s) => s.setShowPinnedOnly)
  const highlightedNoteId = useVaultStore((s) => s.highlightedNoteId)
  const clearHighlightedNote = useVaultStore((s) => s.clearHighlightedNote)
  const desktopSidebarOpen = useVaultStore((s) => s.desktopSidebarOpen)
  const toggleDesktopSidebar = useVaultStore((s) => s.toggleDesktopSidebar)
  const setMobileDrawerOpen = useVaultStore((s) => s.setMobileDrawerOpen)
  const setQuickSwitcherOpen = useVaultStore((s) => s.setQuickSwitcherOpen)
  const exportActiveChannel = useVaultStore((s) => s.exportActiveChannel)
  const stageFilePaths = useVaultStore((s) => s.stageFilePaths)
  const stageBytes = useVaultStore((s) => s.stageBytes)
  const deleteNote = useVaultStore((s) => s.deleteNote)

  const [mobileSearchOpen, setMobileSearchOpen] = useState(false)
  const [isDraggingOver, setIsDraggingOver] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<Note | null>(null)

  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const lastChannelIdRef = useRef<number | null>(null)
  const lastNoteCountRef = useRef<number>(0)

  const pinnedCount = useMemo(() => notes.filter((n) => n.isPinned).length, [notes])

  const visibleNotes = useMemo(() => {
    const q = channelSearchQuery.trim().toLowerCase()
    return notes.filter((note) => {
      if (showPinnedOnly && !note.isPinned) return false
      if (!q) return true
      const inText = note.content.toLowerCase().includes(q)
      const inAttachment = note.attachments.some((a) => a.originalName.toLowerCase().includes(q))
      return inText || inAttachment
    })
  }, [notes, channelSearchQuery, showPinnedOnly])

  const groupedNotes = useMemo(() => groupNotes(visibleNotes), [visibleNotes])

  // Smart scrolling: scroll to bottom ONLY on channel change or newly appended note (never on search/keystroke!)
  useEffect(() => {
    const container = scrollContainerRef.current
    const chId = activeChannel?.id ?? null
    if (!container || chId == null || loadingNotes) return

    const switchedChannel = lastChannelIdRef.current !== chId
    const appendedNote = !switchedChannel && notes.length > lastNoteCountRef.current

    if (switchedChannel && highlightedNoteId == null) {
      container.scrollTop = container.scrollHeight
    } else if (appendedNote && !channelSearchQuery && !showPinnedOnly) {
      if (typeof container.scrollTo === 'function') {
        container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' })
      } else {
        container.scrollTop = container.scrollHeight
      }
    }

    lastChannelIdRef.current = chId
    lastNoteCountRef.current = notes.length
  }, [
    activeChannel?.id,
    loadingNotes,
    notes.length,
    channelSearchQuery,
    showPinnedOnly,
    highlightedNoteId
  ])

  // Scroll to target note when jumping from Ctrl+K global search
  useEffect(() => {
    if (highlightedNoteId == null || loadingNotes) return
    const target = document.getElementById(`note-${highlightedNoteId}`)
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' })
      const timer = window.setTimeout(() => clearHighlightedNote(), 2200)
      return () => window.clearTimeout(timer)
    }
    return undefined
  }, [highlightedNoteId, loadingNotes, clearHighlightedNote])

  // Native Tauri v2 OS drag-and-drop listener (streams OS paths directly to Rust MediaVault)
  useEffect(() => {
    if (!activeChannel) return
    let disposed = false
    let cleanup: (() => void) | null = null
    void getVaultClient()
      .onNativeFileDrop({
        onEnter: () => setIsDraggingOver(true),
        onLeave: () => setIsDraggingOver(false),
        onDrop: (paths) => void stageFilePaths(paths)
      })
      .then((unlisten) => {
        if (disposed) {
          unlisten()
        } else {
          cleanup = unlisten
        }
      })
    return () => {
      disposed = true
      cleanup?.()
    }
  }, [activeChannel, stageFilePaths])

  const handleDropFiles = async (e: React.DragEvent<HTMLElement>): Promise<void> => {
    e.preventDefault()
    setIsDraggingOver(false)
    if (!activeChannel) return
    const files = Array.from(e.dataTransfer.files)
    for (const file of files) {
      const bytes = new Uint8Array(await file.arrayBuffer())
      await stageBytes(bytes, file.name, file.type || undefined)
    }
  }

  return (
    <main
      onDragOver={(e) => {
        if (activeChannel && e.dataTransfer.types.includes('Files')) {
          e.preventDefault()
          setIsDraggingOver(true)
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsDraggingOver(false)
        }
      }}
      onDrop={(e) => void handleDropFiles(e)}
      className="relative flex min-w-0 flex-1 flex-col bg-[var(--bg-canvas)]"
    >
      {/* Top Bar */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-1.5">
          {/* Mobile / Compact Drawer Trigger (< 768px) */}
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            aria-label="Open workspaces and channels"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] md:hidden"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>

          {/* Desktop Sidebar Collapse Trigger (>= 768px) */}
          <button
            type="button"
            onClick={toggleDesktopSidebar}
            aria-label={desktopSidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
            title="Toggle sidebar (Ctrl+\)"
            className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] md:inline-flex"
          >
            <PanelLeft className="h-4 w-4" aria-hidden="true" />
          </button>

          {activeChannel ? (
            <div className="flex min-w-0 items-center gap-1.5">
              <Hash className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
              <h1 className="truncate text-[15px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                {activeChannel.name}
              </h1>
              {activeWorkspace && (
                <span className="hidden truncate text-xs text-[var(--text-muted)] lg:inline">
                  · {activeWorkspace.name}
                </span>
              )}
            </div>
          ) : (
            <h1 className="truncate text-[15px] font-semibold text-[var(--text-primary)]">
              Noteroihan
            </h1>
          )}
        </div>

        {/* Header Controls */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          {activeChannel && (
            <>
              {/* Desktop Channel Search Input */}
              <div className="hidden items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-1 transition-colors focus-within:border-[var(--accent)] sm:flex">
                <Search
                  className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={channelSearchQuery}
                  onChange={(e) => setChannelSearchQuery(e.target.value)}
                  placeholder="Filter channel..."
                  aria-label="Filter notes in current channel"
                  className="w-32 bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none lg:w-44"
                />
                {channelSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setChannelSearchQuery('')}
                    aria-label="Clear filter"
                    className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              {/* Mobile Search Toggle */}
              <button
                type="button"
                onClick={() => setMobileSearchOpen((v) => !v)}
                aria-label="Filter channel notes"
                aria-pressed={mobileSearchOpen}
                className={`inline-flex h-9 w-9 items-center justify-center rounded-lg transition-colors sm:hidden ${
                  mobileSearchOpen || channelSearchQuery
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Search className="h-4 w-4" aria-hidden="true" />
              </button>

              {/* Pinned Filter Toggle */}
              <button
                type="button"
                onClick={() => setShowPinnedOnly(!showPinnedOnly)}
                aria-label={showPinnedOnly ? 'Show all notes' : 'Show pinned notes only'}
                aria-pressed={showPinnedOnly}
                title="Pinned notes"
                className={`inline-flex h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium transition-colors ${
                  showPinnedOnly
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Pin className="h-4 w-4" aria-hidden="true" />
                {pinnedCount > 0 && <span className="tabular-nums">{pinnedCount}</span>}
              </button>

              {/* Export Channel as Markdown */}
              <button
                type="button"
                onClick={() => void exportActiveChannel()}
                aria-label={`Export #${activeChannel.name} as Markdown`}
                title="Export channel to Markdown (.md)"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
              </button>
            </>
          )}

          {/* Global Quick Switcher (Ctrl+K) */}
          <button
            type="button"
            onClick={() => setQuickSwitcherOpen(true)}
            aria-label="Open quick switcher and global search"
            title="Quick switcher & global search (Ctrl+K)"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            <Command className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden md:inline">Jump</span>
            <kbd className="hidden rounded bg-[var(--bg-sidebar)] px-1 py-0.5 font-mono text-[10px] text-[var(--text-muted)] lg:inline">
              Ctrl K
            </kbd>
          </button>
        </div>
      </header>

      {/* Compact Mobile Search Bar */}
      {activeChannel && mobileSearchOpen && (
        <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-3 py-2 sm:hidden">
          <Search className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
          <input
            autoFocus
            type="search"
            value={channelSearchQuery}
            onChange={(e) => setChannelSearchQuery(e.target.value)}
            placeholder={`Search in #${activeChannel.name}...`}
            aria-label="Search in current channel"
            className="min-w-0 flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          {channelSearchQuery && (
            <button
              type="button"
              onClick={() => setChannelSearchQuery('')}
              aria-label="Clear filter"
              className="text-[var(--text-muted)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {/* Active Filter Status Strip */}
      {activeChannel && (showPinnedOnly || channelSearchQuery.trim() !== '') && (
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--accent-soft)]/50 px-4 py-1.5 text-xs text-[var(--text-secondary)]">
          <span>
            Showing <strong className="text-[var(--text-primary)]">{visibleNotes.length}</strong>{' '}
            {showPinnedOnly ? 'pinned ' : ''}
            {visibleNotes.length === 1 ? 'note' : 'notes'}
            {channelSearchQuery.trim() ? ` matching "${channelSearchQuery.trim()}"` : ''}
          </span>
          <button
            type="button"
            onClick={() => {
              setShowPinnedOnly(false)
              setChannelSearchQuery('')
            }}
            className="font-medium text-[var(--accent)] hover:underline"
          >
            Clear filter
          </button>
        </div>
      )}

      {/* Note Feed */}
      <div
        ref={scrollContainerRef}
        className="vault-scroll min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-6"
      >
        {!activeChannel ? (
          <div className="mx-auto flex h-full max-w-md flex-col items-center justify-center text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
              <Sparkles className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Select or create a channel
            </h2>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Organize quick thoughts, code snippets, and screenshots by workspace and `#channel`.
            </p>
          </div>
        ) : loadingNotes ? (
          <div className="w-full space-y-4 py-4" aria-busy="true" aria-label="Loading notes">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex gap-3">
                <div className="h-8 w-8 shrink-0 animate-pulse rounded-full bg-[var(--bg-surface)]" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-32 animate-pulse rounded bg-[var(--bg-surface)]" />
                  <div className="h-4 w-3/4 animate-pulse rounded bg-[var(--bg-surface)]" />
                </div>
              </div>
            ))}
          </div>
        ) : groupedNotes.length === 0 ? (
          <div className="mx-auto flex h-full max-w-md flex-col items-center justify-center text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--bg-surface)] text-[var(--accent)]">
              <Hash className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              {channelSearchQuery || showPinnedOnly
                ? 'No matching notes'
                : `Welcome to #${activeChannel.name}`}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-[var(--text-muted)]">
              {channelSearchQuery || showPinnedOnly
                ? 'Try a different search term or clear your active filter.'
                : 'Type a quick note below, paste a screenshot with Ctrl+V, or drop files anywhere here.'}
            </p>
          </div>
        ) : (
          <div className="w-full pb-2">
            {groupedNotes.map(({ note, isGrouped, dateDivider }) => (
              <div key={note.id}>
                {dateDivider && (
                  <div className="my-4 flex items-center gap-3 first:mt-1">
                    <div className="h-px flex-1 bg-[var(--border-subtle)]" aria-hidden="true" />
                    <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                      {dateDivider}
                    </span>
                    <div className="h-px flex-1 bg-[var(--border-subtle)]" aria-hidden="true" />
                  </div>
                )}
                <NoteItem
                  note={note}
                  isGrouped={isGrouped}
                  isHighlighted={highlightedNoteId === note.id}
                  highlightQuery={channelSearchQuery}
                  onRequestDelete={setPendingDelete}
                />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Composer */}
      {activeChannel && <NoteComposer channel={activeChannel} inputRef={composerRef} />}

      {/* Drag & Drop Overlay */}
      {isDraggingOver && activeChannel && (
        <div className="pointer-events-none absolute inset-3 z-20 flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[var(--accent)] bg-[var(--bg-canvas)]/90 backdrop-blur-[2px]">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
            <Upload className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            Drop files to attach to #{activeChannel.name}
          </p>
        </div>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete this note?"
        description="This permanently removes the note and cleans up any unreferenced attachment files."
        confirmLabel="Delete Note"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) {
            void deleteNote(pendingDelete.id)
            setPendingDelete(null)
          }
        }}
      />
    </main>
  )
}
