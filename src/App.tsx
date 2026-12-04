import { useEffect, useMemo, useRef, useState } from 'react'
import { useVaultStore } from '@/store/useVaultStore'
import { getVaultClient } from '@/shared/vaultClient'
import type { Workspace } from '@/shared/types'
import { WorkspaceRail } from '@/components/layout/WorkspaceRail'
import { ChannelSidebar } from '@/components/layout/ChannelSidebar'
import { MobileNavDrawer } from '@/components/layout/MobileNavDrawer'
import { NoteStream } from '@/components/notes/NoteStream'
import { WorkspaceModal } from '@/components/modals/WorkspaceModal'
import { SettingsModal } from '@/components/modals/SettingsModal'
import { QuickSwitcherModal } from '@/components/modals/QuickSwitcherModal'
import { LightboxModal } from '@/components/modals/LightboxModal'
import { ToastRegion } from '@/components/ui/ToastRegion'

export default function App() {
  const initialize = useVaultStore((s) => s.initialize)
  const workspaces = useVaultStore((s) => s.workspaces)
  const channels = useVaultStore((s) => s.channels)
  const activeWorkspaceId = useVaultStore((s) => s.activeWorkspaceId)
  const activeChannelId = useVaultStore((s) => s.activeChannelId)
  const desktopSidebarOpen = useVaultStore((s) => s.desktopSidebarOpen)
  const toggleDesktopSidebar = useVaultStore((s) => s.toggleDesktopSidebar)
  const setQuickSwitcherOpen = useVaultStore((s) => s.setQuickSwitcherOpen)

  const [wsModalMode, setWsModalMode] = useState<'create' | 'edit' | null>(null)
  const [wsModalTarget, setWsModalTarget] = useState<Workspace | null>(null)
  const composerRef = useRef<HTMLTextAreaElement | null>(null)

  const activeWorkspace = useMemo(
    () => workspaces.find((w) => w.id === activeWorkspaceId) ?? null,
    [workspaces, activeWorkspaceId]
  )
  const activeChannel = useMemo(
    () => channels.find((c) => c.id === activeChannelId) ?? null,
    [channels, activeChannelId]
  )

  useEffect(() => {
    void initialize()
  }, [initialize])

  // Global keyboard shortcuts (Ctrl+K Quick Switcher, Ctrl+\ Toggle Sidebar)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setQuickSwitcherOpen(true)
      } else if ((e.ctrlKey || e.metaKey) && e.key === '\\') {
        e.preventDefault()
        toggleDesktopSidebar()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [setQuickSwitcherOpen, toggleDesktopSidebar])

  // Focus composer when "New Quick Note" is triggered from system tray
  useEffect(() => {
    let disposed = false
    let cleanup: (() => void) | null = null
    void getVaultClient()
      .onQuickCapture(() => {
        const state = useVaultStore.getState()
        state.setSettingsOpen(false)
        state.setQuickSwitcherOpen(false)
        state.setLightboxAttachment(null)
        state.setMobileDrawerOpen(false)
        setWsModalMode(null)
        window.setTimeout(() => composerRef.current?.focus(), 0)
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
  }, [])

  const openCreateWorkspace = (): void => {
    setWsModalTarget(null)
    setWsModalMode('create')
  }

  const openEditWorkspace = (workspace: Workspace): void => {
    setWsModalTarget(workspace)
    setWsModalMode('edit')
  }

  return (
    <div className="flex h-full w-full overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop Navigation (>= 768px) */}
      <div className="hidden h-full shrink-0 md:flex">
        <WorkspaceRail
          onCreateWorkspace={openCreateWorkspace}
          onEditWorkspace={openEditWorkspace}
        />
        {desktopSidebarOpen && (
          <ChannelSidebar activeWorkspace={activeWorkspace} onEditWorkspace={openEditWorkspace} />
        )}
      </div>

      {/* Compact & Mobile Slide-Over Navigation Drawer (< 768px) */}
      <MobileNavDrawer
        activeWorkspace={activeWorkspace}
        onCreateWorkspace={openCreateWorkspace}
        onEditWorkspace={openEditWorkspace}
      />

      {/* Primary Note Stream */}
      <NoteStream
        activeWorkspace={activeWorkspace}
        activeChannel={activeChannel}
        composerRef={composerRef}
      />

      {/* Native <dialog> Modals */}
      <WorkspaceModal
        mode={wsModalMode}
        workspace={wsModalTarget}
        onClose={() => {
          setWsModalMode(null)
          setWsModalTarget(null)
        }}
      />
      <SettingsModal />
      <QuickSwitcherModal />
      <LightboxModal />

      {/* Accessible Notification Region */}
      <ToastRegion />
    </div>
  )
}
