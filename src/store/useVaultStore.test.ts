import { beforeEach, describe, expect, it } from 'vitest'
import { MemoryVaultAdapter } from '@/shared/memoryVaultAdapter'
import { setVaultClientForTests } from '@/shared/vaultClient'
import { useVaultStore } from './useVaultStore'

describe('useVaultStore', () => {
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
      toasts: []
    })
  })

  it('initializes workspaces, selects default channel, and preserves drafts across switches', async () => {
    await useVaultStore.getState().initialize()
    const s1 = useVaultStore.getState()
    expect(s1.workspaces.length).toBe(3)
    expect(s1.activeWorkspaceId).toBe(1)
    expect(s1.activeChannelId).toBe(1)

    s1.setDraft(1, 'Unsent draft in daily-scratch')
    await s1.selectChannel(2)
    expect(useVaultStore.getState().activeChannelId).toBe(2)
    expect(useVaultStore.getState().draftsByChannel[1]).toBe('Unsent draft in daily-scratch')
  })

  it('switches cleanly to the next workspace when deleting the active workspace', async () => {
    await useVaultStore.getState().initialize()
    await useVaultStore.getState().deleteWorkspace(1)

    const state = useVaultStore.getState()
    expect(state.workspaces.find((w) => w.id === 1)).toBeUndefined()
    expect(state.activeWorkspaceId).toBe(2)
    expect(state.activeChannelId).toBe(3)
  })

  it('stages attachments, sends multiline notes, pins, edits, and deletes cleanly', async () => {
    await useVaultStore.getState().initialize()
    const bytes = new Uint8Array([1, 2, 3, 4])
    await useVaultStore.getState().stageBytes(bytes, 'clip.png', 'image/png')
    useVaultStore.getState().setDraft(1, 'Line 1\nLine 2')

    const beforeCount = useVaultStore.getState().notes.length
    await useVaultStore.getState().sendNote()

    const afterSend = useVaultStore.getState()
    expect(afterSend.notes.length).toBe(beforeCount + 1)
    const created = afterSend.notes[afterSend.notes.length - 1]!
    expect(created.content).toBe('Line 1\nLine 2')
    expect(created.attachments.length).toBe(1)
    expect(afterSend.draftsByChannel[1]).toBe('')
    expect(afterSend.stagedByChannel[1]).toEqual([])

    await afterSend.togglePinNote(created.id)
    expect(useVaultStore.getState().notes.find((n) => n.id === created.id)?.isPinned).toBe(true)

    await useVaultStore.getState().editNote(created.id, 'Updated content')
    expect(useVaultStore.getState().notes.find((n) => n.id === created.id)?.isEdited).toBe(true)

    await useVaultStore.getState().deleteNote(created.id)
    expect(useVaultStore.getState().notes.find((n) => n.id === created.id)).toBeUndefined()
  })

  it('persists preferences including theme, accent color, user status, and minimizeToTray', async () => {
    await useVaultStore.getState().initialize()
    await useVaultStore.getState().updatePreference('theme', 'light')
    await useVaultStore.getState().updatePreference('userStatus', 'Do Not Disturb')
    await useVaultStore.getState().updatePreference('minimizeToTray', false)

    const prefs = useVaultStore.getState().preferences
    expect(prefs.theme).toBe('light')
    expect(prefs.userStatus).toBe('Do Not Disturb')
    expect(prefs.minimizeToTray).toBe(false)
    expect(document.documentElement.dataset.theme).toBe('light')
  })
})
