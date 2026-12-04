import { useState } from 'react'
import { Check, Hash, Pencil, Plus, SlidersHorizontal, Trash2, X } from 'lucide-react'
import { useVaultStore } from '@/store/useVaultStore'
import type { Channel, Workspace } from '@/shared/types'
import { ProfileBar } from './ProfileBar'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'

interface ChannelSidebarProps {
  activeWorkspace: Workspace | null
  onEditWorkspace: (workspace: Workspace) => void
}

export function ChannelSidebar({ activeWorkspace, onEditWorkspace }: ChannelSidebarProps) {
  const channels = useVaultStore((s) => s.channels)
  const loadingChannels = useVaultStore((s) => s.loadingChannels)
  const activeChannelId = useVaultStore((s) => s.activeChannelId)
  const selectChannel = useVaultStore((s) => s.selectChannel)
  const createChannel = useVaultStore((s) => s.createChannel)
  const updateChannel = useVaultStore((s) => s.updateChannel)
  const deleteChannel = useVaultStore((s) => s.deleteChannel)

  const [isCreating, setIsCreating] = useState(false)
  const [newName, setNewName] = useState('')

  const [editingId, setEditingId] = useState<number | null>(null)
  const [editName, setEditName] = useState('')

  const [pendingDelete, setPendingDelete] = useState<Channel | null>(null)

  const submitCreate = async (): Promise<void> => {
    const trimmed = newName.trim()
    if (!trimmed) {
      setIsCreating(false)
      return
    }
    const created = await createChannel(trimmed)
    if (created) {
      setNewName('')
      setIsCreating(false)
    }
  }

  const submitEdit = async (id: number): Promise<void> => {
    const trimmed = editName.trim()
    if (!trimmed) {
      setEditingId(null)
      return
    }
    await updateChannel(id, trimmed)
    setEditingId(null)
  }

  return (
    <aside className="flex h-full min-w-0 flex-1 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] md:w-56 md:flex-none md:shrink-0 lg:w-60">
      {/* Workspace Header */}
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-3.5">
        <button
          type="button"
          disabled={!activeWorkspace}
          onClick={() => activeWorkspace && onEditWorkspace(activeWorkspace)}
          title={activeWorkspace ? `Workspace settings for ${activeWorkspace.name}` : undefined}
          className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md py-1 text-left transition-colors hover:text-[var(--accent)] disabled:opacity-50"
        >
          <span className="truncate text-[15px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
            {activeWorkspace?.name ?? 'No Workspace'}
          </span>
          {activeWorkspace && (
            <SlidersHorizontal
              className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
              aria-hidden="true"
            />
          )}
        </button>

        {activeWorkspace && (
          <button
            type="button"
            onClick={() => {
              setIsCreating(true)
              setNewName('')
            }}
            aria-label="New channel"
            title="New channel"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Channels List */}
      <nav
        aria-label="Channels"
        className="vault-scroll min-h-0 flex-1 overflow-y-auto px-2 py-2.5"
      >
        <div className="mb-1.5 flex items-center justify-between px-2 text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
          <span>Channels</span>
          <span className="tabular-nums">{channels.length}</span>
        </div>

        {isCreating && (
          <div className="mb-2 flex items-center gap-1 rounded-lg border border-[var(--accent)] bg-[var(--bg-input)] px-2 py-1.5">
            <Hash className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
            <input
              autoFocus
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  if (e.nativeEvent.isComposing || e.keyCode === 229) return
                  void submitCreate()
                }
                if (e.key === 'Escape') {
                  setIsCreating(false)
                  setNewName('')
                }
              }}
              placeholder="new-channel"
              aria-label="New channel name"
              className="min-w-0 flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void submitCreate()}
              aria-label="Create channel"
              className="inline-flex h-6 w-6 items-center justify-center rounded text-[var(--success)] hover:bg-[var(--bg-surface-hover)]"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                setIsCreating(false)
                setNewName('')
              }}
              aria-label="Cancel creating channel"
              className="inline-flex h-6 w-6 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {loadingChannels ? (
          <div className="space-y-1.5 px-1" aria-busy="true" aria-label="Loading channels">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-8 animate-pulse rounded-lg bg-[var(--bg-surface)]/70" />
            ))}
          </div>
        ) : channels.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[var(--border-subtle)] px-3 py-4 text-center">
            <p className="text-xs text-[var(--text-muted)]">No channels yet.</p>
            {activeWorkspace && (
              <button
                type="button"
                onClick={() => setIsCreating(true)}
                className="mt-2 inline-flex items-center gap-1 rounded-md bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-medium text-[var(--accent)] hover:opacity-90"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add first channel
              </button>
            )}
          </div>
        ) : (
          <ul className="space-y-0.5">
            {channels.map((channel) => {
              const isActive = channel.id === activeChannelId
              const isEditing = editingId === channel.id

              if (isEditing) {
                return (
                  <li key={channel.id}>
                    <div className="flex items-center gap-1 rounded-lg border border-[var(--accent)] bg-[var(--bg-input)] px-2 py-1.5">
                      <Hash
                        className="h-4 w-4 shrink-0 text-[var(--text-muted)]"
                        aria-hidden="true"
                      />
                      <input
                        autoFocus
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            if (e.nativeEvent.isComposing || e.keyCode === 229) return
                            void submitEdit(channel.id)
                          }
                          if (e.key === 'Escape') setEditingId(null)
                        }}
                        onBlur={() => void submitEdit(channel.id)}
                        aria-label={`Rename channel ${channel.name}`}
                        className="min-w-0 flex-1 bg-transparent text-sm text-[var(--text-primary)] focus:outline-none"
                      />
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => void submitEdit(channel.id)}
                        aria-label="Save channel name"
                        className="inline-flex h-6 w-6 items-center justify-center rounded text-[var(--success)] hover:bg-[var(--bg-surface-hover)]"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                )
              }

              return (
                <li key={channel.id} className="group relative flex items-center">
                  <button
                    type="button"
                    onClick={() => void selectChannel(channel.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors [@media(hover:none)]:pr-16 ${
                      isActive
                        ? 'bg-[var(--accent-soft)] font-medium text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Hash
                      className={`h-4 w-4 shrink-0 ${
                        isActive ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1 truncate">{channel.name}</span>
                    {channel.noteCount > 0 && (
                      <span className="shrink-0 text-[11px] tabular-nums text-[var(--text-muted)] group-hover:hidden group-focus-within:hidden [@media(hover:none)]:hidden">
                        {channel.noteCount}
                      </span>
                    )}
                  </button>

                  <div className="absolute right-1.5 hidden items-center gap-0.5 rounded-md bg-[var(--bg-sidebar)]/95 pl-1 group-hover:flex group-focus-within:flex [@media(hover:none)]:flex">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(channel.id)
                        setEditName(channel.name)
                      }}
                      aria-label={`Rename channel ${channel.name}`}
                      title="Rename channel"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDelete(channel)}
                      aria-label={`Delete channel ${channel.name}`}
                      title="Delete channel"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </nav>

      <ProfileBar />

      <ConfirmDialog
        open={pendingDelete !== null}
        title={`Delete #${pendingDelete?.name ?? ''}?`}
        description="Every note and managed attachment inside this channel will be permanently removed. This cannot be undone."
        confirmLabel="Delete Channel"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) {
            void deleteChannel(pendingDelete.id)
            setPendingDelete(null)
          }
        }}
      />
    </aside>
  )
}
