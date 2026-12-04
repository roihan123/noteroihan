import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { useVaultStore } from '@/store/useVaultStore'
import type { Workspace } from '@/shared/types'
import { WorkspaceRail } from './WorkspaceRail'
import { ChannelSidebar } from './ChannelSidebar'

interface MobileNavDrawerProps {
  activeWorkspace: Workspace | null
  onCreateWorkspace: () => void
  onEditWorkspace: (workspace: Workspace) => void
}

/**
 * Responsive slide-over navigation drawer using native <dialog> top-layer modal
 * so narrow split-screen (520px) and mobile (390px) viewports keep full workspace + channel access.
 */
export function MobileNavDrawer({
  activeWorkspace,
  onCreateWorkspace,
  onEditWorkspace
}: MobileNavDrawerProps) {
  const open = useVaultStore((s) => s.mobileDrawerOpen)
  const setOpen = useVaultStore((s) => s.setMobileDrawerOpen)
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    const onClose = (): void => {
      dialog.returnValue = ''
      setOpen(false)
    }
    dialog.addEventListener('close', onClose)
    return () => dialog.removeEventListener('close', onClose)
  }, [open, setOpen])

  if (!open) return null

  return (
    <dialog
      ref={dialogRef}
      className="vault-drawer"
      aria-label="Workspaces and channels navigation"
      onClick={(e) => {
        if (e.target === dialogRef.current) {
          setOpen(false)
        }
      }}
    >
      <div className="animate-drawer-in relative flex h-full w-[min(312px,calc(100vw-56px))] bg-[var(--bg-sidebar)] shadow-[var(--shadow-lg)]">
        <WorkspaceRail
          onCreateWorkspace={() => {
            setOpen(false)
            onCreateWorkspace()
          }}
          onEditWorkspace={(ws) => {
            setOpen(false)
            onEditWorkspace(ws)
          }}
        />
        <div className="relative flex min-w-0 flex-1 flex-col">
          <ChannelSidebar
            activeWorkspace={activeWorkspace}
            onEditWorkspace={(ws) => {
              setOpen(false)
              onEditWorkspace(ws)
            }}
          />
          <button
            type="button"
            autoFocus
            onClick={() => setOpen(false)}
            aria-label="Close navigation drawer"
            className="absolute top-2.5 -right-12 inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-[var(--shadow-md)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </dialog>
  )
}
