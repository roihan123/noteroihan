import { useEffect, useMemo, useState } from 'react'
import { FileText, Hash, Pin, Search } from 'lucide-react'
import { useVaultStore } from '@/store/useVaultStore'
import type { Channel, SearchResult } from '@/shared/types'
import { formatNoteFullTimestamp } from '@/utils/noteGrouping'
import { ModalDialog } from '@/components/ui/ModalDialog'

type SwitcherItem =
  | { kind: 'channel'; channel: Channel; workspaceName: string }
  | { kind: 'note'; result: SearchResult }

export function QuickSwitcherModal() {
  const open = useVaultStore((s) => s.isQuickSwitcherOpen)
  const setOpen = useVaultStore((s) => s.setQuickSwitcherOpen)
  const workspaces = useVaultStore((s) => s.workspaces)
  const allChannels = useVaultStore((s) => s.allChannels)
  const refreshAllChannels = useVaultStore((s) => s.refreshAllChannels)
  const selectWorkspace = useVaultStore((s) => s.selectWorkspace)
  const searchGlobal = useVaultStore((s) => s.searchGlobal)
  const jumpToSearchResult = useVaultStore((s) => s.jumpToSearchResult)

  const [query, setQuery] = useState('')
  const [noteResults, setNoteResults] = useState<SearchResult[]>([])
  const [searching, setSearching] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)

  const workspaceMap = useMemo(() => new Map(workspaces.map((w) => [w.id, w.name])), [workspaces])

  useEffect(() => {
    if (open) {
      setQuery('')
      setNoteResults([])
      setActiveIndex(0)
      void refreshAllChannels()
    }
  }, [open, refreshAllChannels])

  useEffect(() => {
    if (!open) return
    const trimmed = query.trim()
    if (!trimmed) {
      setNoteResults([])
      setSearching(false)
      return
    }
    let cancelled = false
    setSearching(true)
    const timer = window.setTimeout(() => {
      void searchGlobal(trimmed).then((rows) => {
        if (!cancelled) {
          setNoteResults(rows)
          setSearching(false)
        }
      })
    }, 110)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [open, query, searchGlobal])

  const matchingChannels = useMemo<SwitcherItem[]>(() => {
    const q = query.trim().toLowerCase()
    return allChannels
      .filter((ch) => {
        if (!q) return true
        const wsName = workspaceMap.get(ch.workspaceId)?.toLowerCase() ?? ''
        return ch.name.toLowerCase().includes(q) || wsName.includes(q)
      })
      .slice(0, 8)
      .map((channel) => ({
        kind: 'channel',
        channel,
        workspaceName: workspaceMap.get(channel.workspaceId) ?? 'Workspace'
      }))
  }, [allChannels, query, workspaceMap])

  const items = useMemo<SwitcherItem[]>(() => {
    const noteItems: SwitcherItem[] = noteResults.map((result) => ({ kind: 'note', result }))
    return [...matchingChannels, ...noteItems]
  }, [matchingChannels, noteResults])

  useEffect(() => {
    setActiveIndex(0)
  }, [items.length, query])

  const activateItem = async (item: SwitcherItem): Promise<void> => {
    if (item.kind === 'channel') {
      setOpen(false)
      await selectWorkspace(item.channel.workspaceId, item.channel.id)
    } else {
      await jumpToSearchResult(item.result)
    }
  }

  return (
    <ModalDialog
      open={open}
      title="Quick Switcher"
      ariaLabel="Quick switcher and global search"
      hideHeader
      onClose={() => setOpen(false)}
      maxWidthClass="w-[min(580px,calc(100vw-24px))]"
    >
      <div className="flex items-center gap-2.5 border-b border-[var(--border-subtle)] px-4 py-3">
        <Search className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
        <input
          autoFocus
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setActiveIndex((prev) => (items.length === 0 ? 0 : (prev + 1) % items.length))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setActiveIndex((prev) =>
                items.length === 0 ? 0 : (prev - 1 + items.length) % items.length
              )
            } else if (e.key === 'Enter' && items[activeIndex]) {
              e.preventDefault()
              if (e.nativeEvent.isComposing || e.keyCode === 229) return
              void activateItem(items[activeIndex]!)
            }
          }}
          placeholder="Jump to channel or search all notes..."
          aria-label="Jump to channel or search all notes"
          className="min-w-0 flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
        />
        <kbd className="hidden rounded border border-[var(--border-strong)] bg-[var(--bg-sidebar)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-muted)] sm:inline-block">
          ESC
        </kbd>
      </div>

      <div className="vault-scroll max-h-[min(60dvh,420px)] overflow-y-auto p-2">
        {items.length === 0 ? (
          <div className="px-4 py-8 text-center text-sm text-[var(--text-muted)]">
            {searching ? 'Searching vault...' : 'No matching channels or notes found.'}
          </div>
        ) : (
          <ul role="listbox" aria-label="Search results" className="space-y-0.5">
            {items.map((item, idx) => {
              const selected = idx === activeIndex
              if (item.kind === 'channel') {
                return (
                  <li key={`ch-${item.channel.id}`}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => void activateItem(item)}
                      className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                        selected
                          ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <Hash
                          className="h-4 w-4 shrink-0 text-[var(--accent)]"
                          aria-hidden="true"
                        />
                        <span className="truncate font-medium">{item.channel.name}</span>
                      </span>
                      <span className="shrink-0 text-xs text-[var(--text-muted)]">
                        {item.workspaceName}
                      </span>
                    </button>
                  </li>
                )
              }

              const r = item.result
              return (
                <li key={`note-${r.noteId}`}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => void activateItem(item)}
                    className={`flex w-full flex-col gap-1 rounded-lg px-3 py-2 text-left transition-colors ${
                      selected
                        ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                      <span className="flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
                        <FileText className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                        <span>
                          {r.workspaceName} / #{r.channelName}
                        </span>
                        {r.isPinned && (
                          <Pin className="h-3 w-3 text-[var(--warning)]" aria-hidden="true" />
                        )}
                      </span>
                      <span className="shrink-0 tabular-nums">
                        {formatNoteFullTimestamp(r.timestamp)}
                      </span>
                    </div>
                    <p className="line-clamp-2 text-sm text-[var(--text-primary)]">{r.content}</p>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <div className="flex items-center justify-between border-t border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-4 py-2 text-[11px] text-[var(--text-muted)]">
        <span>↑↓ Navigate · Enter Open</span>
        <span>SQLite FTS5 Search</span>
      </div>
    </ModalDialog>
  )
}
