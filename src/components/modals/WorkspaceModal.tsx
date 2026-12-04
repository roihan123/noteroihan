import { useEffect, useState } from 'react'
import { Download, ImagePlus, Trash2 } from 'lucide-react'
import { useVaultStore } from '@/store/useVaultStore'
import type { Workspace } from '@/shared/types'
import { getWorkspaceInitials } from '@/utils/color'
import { ModalDialog } from '@/components/ui/ModalDialog'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'

interface WorkspaceModalProps {
  mode: 'create' | 'edit' | null
  workspace: Workspace | null
  onClose: () => void
}

export function WorkspaceModal({ mode, workspace, onClose }: WorkspaceModalProps) {
  const createWorkspace = useVaultStore((s) => s.createWorkspace)
  const updateWorkspace = useVaultStore((s) => s.updateWorkspace)
  const pickWorkspaceIcon = useVaultStore((s) => s.pickWorkspaceIcon)
  const deleteWorkspace = useVaultStore((s) => s.deleteWorkspace)
  const exportWorkspace = useVaultStore((s) => s.exportWorkspace)
  const liveWorkspace = useVaultStore((s) =>
    workspace ? (s.workspaces.find((w) => w.id === workspace.id) ?? workspace) : null
  )

  const [name, setName] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const targetId = liveWorkspace?.id ?? null

  useEffect(() => {
    if (mode === 'create') {
      setName('')
    } else if (mode === 'edit' && liveWorkspace) {
      setName(liveWorkspace.name)
    }
    // Only reset input when opening or switching target workspace, not when icon updates
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, targetId])

  const isOpen = mode !== null
  const isEdit = mode === 'edit' && liveWorkspace !== null

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return

    if (isEdit && liveWorkspace) {
      await updateWorkspace(liveWorkspace.id, trimmed, false)
    } else {
      await createWorkspace(trimmed)
    }
    onClose()
  }

  return (
    <>
      <ModalDialog
        open={isOpen}
        title={isEdit ? 'Workspace Settings' : 'Create Workspace'}
        onClose={onClose}
      >
        <form onSubmit={(e) => void handleSubmit(e)}>
          <div className="space-y-5 px-5 py-5">
            {isEdit && liveWorkspace && (
              <div className="flex flex-col items-center gap-3">
                <button
                  type="button"
                  onClick={() => void pickWorkspaceIcon(liveWorkspace.id)}
                  className="group relative flex h-20 w-20 items-center justify-center overflow-hidden rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] text-lg font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--accent)]"
                  title="Choose workspace icon"
                >
                  {liveWorkspace.iconUrl ? (
                    <>
                      <img
                        src={liveWorkspace.iconUrl}
                        alt={liveWorkspace.name}
                        className="h-full w-full object-cover transition-opacity group-hover:opacity-45"
                      />
                      <span className="absolute inset-0 flex items-center justify-center text-xs font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100">
                        Change
                      </span>
                    </>
                  ) : (
                    <div className="flex flex-col items-center gap-1">
                      <ImagePlus className="h-5 w-5 text-[var(--text-muted)]" aria-hidden="true" />
                      <span className="text-[11px] font-medium text-[var(--text-muted)]">
                        {getWorkspaceInitials(liveWorkspace.name)}
                      </span>
                    </div>
                  )}
                </button>
                <div className="flex items-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => void pickWorkspaceIcon(liveWorkspace.id)}
                    className="font-medium text-[var(--accent)] hover:underline"
                  >
                    {liveWorkspace.iconUrl ? 'Change icon' : 'Upload icon'}
                  </button>
                  {liveWorkspace.iconUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        void updateWorkspace(
                          liveWorkspace.id,
                          name.trim() || liveWorkspace.name,
                          true
                        )
                      }
                      className="font-medium text-[var(--danger)] hover:underline"
                    >
                      Remove icon
                    </button>
                  )}
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="workspace-name-input"
                className="mb-1.5 block text-xs font-semibold tracking-wide text-[var(--text-secondary)] uppercase"
              >
                Workspace Name
              </label>
              <input
                id="workspace-name-input"
                autoFocus
                required
                maxLength={80}
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Engineering, Daily Journal"
                className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            {isEdit && liveWorkspace && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-3.5 py-2.5">
                <div>
                  <div className="text-sm font-medium text-[var(--text-primary)]">
                    Export as Markdown
                  </div>
                  <div className="text-xs text-[var(--text-muted)]">
                    Save every channel &amp; attachment in this workspace
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void exportWorkspace(liveWorkspace.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-hover)]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Export
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-5 py-3">
            {isEdit && liveWorkspace ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-[var(--danger)] transition-colors hover:bg-[var(--danger-soft)]"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Delete Workspace
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-hover)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!name.trim()}
                className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[var(--accent-fg)] transition-opacity hover:opacity-90 disabled:opacity-45"
              >
                {isEdit ? 'Save Changes' : 'Create'}
              </button>
            </div>
          </div>
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={confirmDelete && liveWorkspace !== null}
        title={`Delete "${liveWorkspace?.name ?? ''}"?`}
        description="This permanently deletes all channels, notes, and managed attachments inside this workspace."
        confirmLabel="Delete Workspace"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          if (liveWorkspace) {
            void deleteWorkspace(liveWorkspace.id)
          }
          setConfirmDelete(false)
          onClose()
        }}
      />
    </>
  )
}
