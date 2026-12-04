import type { Note } from '@/shared/types'

const GROUP_WINDOW_MS = 5 * 60 * 1000

export interface GroupedNoteEntry {
  note: Note
  /** True when this note visually continues the previous note within 5 minutes on the same day. */
  isGrouped: boolean
  /** Date divider label shown immediately above this note when the calendar day changes. */
  dateDivider: string | null
}

export function parseNoteDate(timestamp: string): Date {
  if (!timestamp) return new Date()
  const normalized = timestamp.includes('T') ? timestamp : `${timestamp.replace(' ', 'T')}Z`
  const date = new Date(normalized)
  return Number.isNaN(date.getTime()) ? new Date() : date
}

export function toLocalDateKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function formatDateDivider(date: Date, now: Date = new Date()): string {
  const targetKey = toLocalDateKey(date)
  const todayKey = toLocalDateKey(now)
  if (targetKey === todayKey) return 'Today'

  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (targetKey === toLocalDateKey(yesterday)) return 'Yesterday'

  const sameYear = date.getFullYear() === now.getFullYear()
  return date.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' })
  })
}

export function formatNoteTime(timestamp: string): string {
  const date = parseNoteDate(timestamp)
  return date.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit'
  })
}

export function formatNoteFullTimestamp(timestamp: string): string {
  const date = parseNoteDate(timestamp)
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

/**
 * Computes date dividers and 5-minute message grouping so back-to-back personal notes
 * feel calm and scannable without repeated header chrome.
 */
export function groupNotes(notes: Note[], now: Date = new Date()): GroupedNoteEntry[] {
  const result: GroupedNoteEntry[] = []
  let prevDateKey: string | null = null
  let prevTimeMs: number | null = null

  for (const note of notes) {
    const date = parseNoteDate(note.timestamp)
    const dateKey = toLocalDateKey(date)
    const timeMs = date.getTime()

    const dateChanged = dateKey !== prevDateKey
    const withinWindow =
      !dateChanged &&
      prevTimeMs !== null &&
      timeMs - prevTimeMs >= 0 &&
      timeMs - prevTimeMs <= GROUP_WINDOW_MS

    // Pinned notes always display a full header so their pin badge is immediately obvious.
    const isGrouped = withinWindow && !note.isPinned

    result.push({
      note,
      isGrouped,
      dateDivider: dateChanged ? formatDateDivider(date, now) : null
    })

    prevDateKey = dateKey
    prevTimeMs = timeMs
  }

  return result
}
