import { describe, expect, it } from 'vitest'
import type { Note } from '@/shared/types'
import { formatDateDivider, groupNotes } from './noteGrouping'

function makeNote(id: number, timestamp: string, isPinned = false): Note {
  return {
    id,
    channelId: 1,
    content: `Note ${id}`,
    timestamp,
    updatedAt: null,
    isEdited: false,
    isPinned,
    attachments: []
  }
}

describe('noteGrouping', () => {
  it('groups consecutive notes within 5 minutes and splits after 5 minutes', () => {
    const now = new Date(2026, 7, 15, 14, 0, 0)
    const notes = [
      makeNote(1, new Date(2026, 7, 15, 10, 0, 0).toISOString()),
      makeNote(2, new Date(2026, 7, 15, 10, 3, 0).toISOString()),
      makeNote(3, new Date(2026, 7, 15, 10, 12, 0).toISOString())
    ]

    const grouped = groupNotes(notes, now)
    expect(grouped[0]?.isGrouped).toBe(false)
    expect(grouped[0]?.dateDivider).toBe('Today')
    expect(grouped[1]?.isGrouped).toBe(true)
    expect(grouped[1]?.dateDivider).toBeNull()
    expect(grouped[2]?.isGrouped).toBe(false)
    expect(grouped[2]?.dateDivider).toBeNull()
  })

  it('never hides header on pinned notes or across day boundaries', () => {
    const now = new Date(2026, 7, 16, 12, 0, 0)
    const notes = [
      makeNote(1, new Date(2026, 7, 15, 23, 58, 0).toISOString()),
      makeNote(2, new Date(2026, 7, 15, 23, 59, 0).toISOString(), true),
      makeNote(3, new Date(2026, 7, 16, 0, 1, 0).toISOString())
    ]

    const grouped = groupNotes(notes, now)
    expect(grouped[0]?.dateDivider).toBe('Yesterday')
    expect(grouped[1]?.isGrouped).toBe(false)
    expect(grouped[2]?.dateDivider).toBe('Today')
    expect(grouped[2]?.isGrouped).toBe(false)
  })

  it('formats Today and Yesterday cleanly', () => {
    const now = new Date(2026, 7, 16, 15, 0, 0)
    expect(formatDateDivider(new Date(2026, 7, 16, 8, 0, 0), now)).toBe('Today')
    expect(formatDateDivider(new Date(2026, 7, 15, 22, 0, 0), now)).toBe('Yesterday')
  })
})
