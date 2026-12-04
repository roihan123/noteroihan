import { Plus } from 'lucide-react'
import { useVaultStore } from '@/store/useVaultStore'
import { getWorkspaceInitials } from '@/utils/color'
import type { Workspace } from '@/shared/types'

interface WorkspaceRailProps {
  onCreateWorkspace: () => void
  onEditWorkspace: (workspace: Workspace) => void
}

export function WorkspaceRail({ onCreateWorkspace, onEditWorkspace }: WorkspaceRailProps) {
  const workspaces = useVaultStore((s) => s.workspaces)
  const activeWorkspaceId = useVaultStore((s) => s.activeWorkspaceId)
  const selectWorkspace = useVaultStore((s) => s.selectWorkspace)

  return (
    <nav
      aria-label="Workspaces"
      className="vault-scroll flex h-full w-[68px] shrink-0 flex-col items-center gap-2 overflow-y-auto border-r border-[var(--border-subtle)] bg-[var(--bg-rail)] py-3"
    >
      {workspaces.map((workspace) => {
        const isActive = workspace.id === activeWorkspaceId
        return (
          <div key={workspace.id} className="relative flex w-full items-center justify-center">
            <span
              aria-hidden="true"
              className={`absolute left-0 w-1 rounded-r-full transition-all duration-150 ${
                isActive ? 'h-8 bg-[var(--accent)] opacity-100' : 'h-0 opacity-0'
              }`}
            />
            <button
              type="button"
              onClick={() => void selectWorkspace(workspace.id)}
              onContextMenu={(e) => {
                e.preventDefault()
                onEditWorkspace(workspace)
              }}
              aria-label={`${workspace.name} workspace`}
              aria-current={isActive ? 'page' : undefined}
              title={`${workspace.name} (Right-click for settings)`}
              className={`group relative flex h-11 w-11 items-center justify-center overflow-hidden text-sm font-semibold transition-all duration-150 ${
                isActive
                  ? 'rounded-[14px] bg-[var(--accent)] text-[var(--accent-fg)] shadow-[var(--shadow-sm)]'
                  : 'rounded-[22px] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:rounded-[14px] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)]'
              }`}
            >
              {workspace.iconUrl ? (
                <img
                  src={workspace.iconUrl}
                  alt={workspace.name}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              ) : (
                <span>{getWorkspaceInitials(workspace.name)}</span>
              )}
            </button>
          </div>
        )
      })}

      <div className="my-1 h-px w-8 bg-[var(--border-subtle)]" aria-hidden="true" />

      <button
        type="button"
        onClick={onCreateWorkspace}
        aria-label="Create workspace"
        title="Create workspace"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[22px] border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-all duration-150 hover:rounded-[14px] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
      >
        <Plus className="h-5 w-5" aria-hidden="true" />
      </button>
    </nav>
  )
}
