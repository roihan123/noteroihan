import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryVaultAdapter } from '@/shared/memoryVaultAdapter'
import { setVaultClientForTests } from '@/shared/vaultClient'
import { useVaultStore } from '@/store/useVaultStore'
import App from './App'

describe('Noteroihan App UI integration', () => {
  beforeEach(() => {
    setVaultClientForTests(new MemoryVaultAdapter({ seed: true }))
    useVaultStore.setState({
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
      desktopSidebarOpen: true,
      mobileDrawerOpen: false,
      isSettingsOpen: false,
      isQuickSwitcherOpen: false,
      lightboxAttachment: null,
      toasts: []
    })
  })

  it('loads workspaces, sends a note, filters channel notes, and switches themes cleanly', async () => {
    const user = userEvent.setup()
    render(<App />)

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'daily-scratch' })).toBeInTheDocument()
    })

    // Type and send a new note via Enter
    const composer = screen.getByLabelText('Write a note in daily-scratch')
    await user.type(composer, 'Testing **Rust** + React 19{Enter}')

    await waitFor(() => {
      expect(screen.getByText('Rust')).toBeInTheDocument()
    })

    // Filter channel notes
    const searchInput = screen.getByLabelText('Filter notes in current channel')
    await user.type(searchInput, 'SQLite')
    expect(screen.getByText(/Showing/)).toBeInTheDocument()

    // Open settings and switch to Daylight Paper (light theme)
    await user.click(screen.getByLabelText('Open appearance and app settings'))
    await user.click(screen.getByRole('button', { name: /Daylight Paper/i }))
    expect(document.documentElement.dataset.theme).toBe('light')
  })
})
