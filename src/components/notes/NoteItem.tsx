import { useState } from 'react'
import { Check, Copy, MoreHorizontal, Pencil, Pin, Trash2 } from 'lucide-react'
import type { Note } from '@/shared/types'
import { useVaultStore } from '@/store/useVaultStore'
import { formatNoteFullTimestamp, formatNoteTime } from '@/utils/noteGrouping'
import { MarkdownContent } from './MarkdownContent'
import { AttachmentGrid } from './AttachmentGrid'

interface NoteItemProps {
  note: Note
  isGrouped: boolean
  isHighlighted: boolean
  highlightQuery?: string
  onRequestDelete: (note: Note) => void
}

export function NoteItem({
  note,
  isGrouped,
  isHighlighted,
  highlightQuery,
  onRequestDelete
}: NoteItemProps) {
  const editNote = useVaultStore((s) => s.editNote)
  const togglePinNote = useVaultStore((s) => s.togglePinNote)

  const [isEditing, setIsEditing] = useState(false)
  const [editText, setEditText] = useState(note.content)
  const [copied, setCopied] = useState(false)
  const [touchActionsOpen, setTouchActionsOpen] = useState(false)

  const isCoarsePointer = (): boolean =>
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches

  const startEdit = (): void => {
    setEditText(note.content)
    setTouchActionsOpen(false)
    setIsEditing(true)
  }

  const saveEdit = async (): Promise<void> => {
    if (!editText.trim() && note.attachments.length === 0) return
    await editNote(note.id, editText)
    setIsEditing(false)
  }

  const copyNote = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(note.content)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      // Ignore if clipboard API unavailable
    }
  }

  const shortTime = formatNoteTime(note.timestamp)
  const fullTime = formatNoteFullTimestamp(note.timestamp)

  return (
    <article
      id={`note-${note.id}`}
      className={`group relative flex gap-3 rounded-xl px-2.5 transition-colors ${
        isGrouped ? 'py-1' : 'mt-3 pt-2 pb-1.5'
      } ${
        isHighlighted
          ? 'bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]'
          : 'hover:bg-[var(--bg-surface-hover)]/65'
      }`}
    >
      {/* Left Gutter: compact avatar on group start, subtle hover time on consecutive notes */}
      <div className="flex w-9 shrink-0 justify-center">
        {isGrouped ? (
          <time
            dateTime={note.timestamp}
            title={fullTime}
            className="mt-1 select-none text-[10px] tabular-nums text-[var(--text-muted)] opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
          >
            {shortTime}
          </time>
        ) : (
          <div
            aria-hidden="true"
            className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-full bg-[var(--accent)] text-[11px] font-semibold text-[var(--accent-fg)]"
          >
            ME
          </div>
        )}
      </div>

      {/* Main Content */}
      <div className="min-w-0 flex-1 pr-2">
        {!isGrouped && (
          <div className="mb-0.5 flex flex-wrap items-baseline gap-2">
            <span className="text-sm font-semibold text-[var(--text-primary)]">Me</span>
            <time
              dateTime={note.timestamp}
              title={fullTime}
              className="text-xs tabular-nums text-[var(--text-muted)]"
            >
              {shortTime}
            </time>
            {note.isPinned && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)]">
                <Pin className="h-2.5 w-2.5" aria-hidden="true" />
                Pinned
              </span>
            )}
            {note.isEdited && (
              <span className="text-[11px] text-[var(--text-muted)]">(edited)</span>
            )}
          </div>
        )}

        {isEditing ? (
          <div className="mt-1 space-y-2">
            <textarea
              autoFocus
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !isCoarsePointer()) {
                  e.preventDefault()
                  if (e.nativeEvent.isComposing || e.keyCode === 229) return
                  void saveEdit()
                } else if (e.key === 'Escape') {
                  e.preventDefault()
                  setIsEditing(false)
                }
              }}
              aria-label="Edit note content"
              className="composer-textarea w-full rounded-lg border border-[var(--accent)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
              <span className="hidden sm:inline">
                Enter to save · Shift+Enter for new line · Esc to cancel
              </span>
              <span className="sm:hidden">Tap Save when finished</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void saveEdit()}
                  className="rounded-md bg-[var(--accent)] px-2.5 py-1 text-xs font-medium text-[var(--accent-fg)] hover:opacity-90"
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        ) : (
          <>
            {note.content && (
              <MarkdownContent content={note.content} highlightQuery={highlightQuery} />
            )}
            {isGrouped && note.isEdited && (
              <span className="mt-0.5 inline-block text-[11px] text-[var(--text-muted)]">
                (edited)
              </span>
            )}
          </>
        )}

        <AttachmentGrid attachments={note.attachments} />

        {/* Non-overlapping inline touch action strip (shown when expanded on touch devices) */}
        {!isEditing && touchActionsOpen && (
          <div className="mt-2 hidden flex-wrap items-center gap-1.5 [@media(hover:none)]:flex">
            {note.content && (
              <button
                type="button"
                onClick={() => void copyNote()}
                aria-label="Copy note text"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-xs font-medium text-[var(--text-secondary)] active:bg-[var(--bg-surface-hover)]"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-[var(--success)]" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                void togglePinNote(note.id)
                setTouchActionsOpen(false)
              }}
              aria-label={note.isPinned ? 'Unpin note' : 'Pin note'}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-xs font-medium active:bg-[var(--bg-surface-hover)] ${
                note.isPinned ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              <Pin className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{note.isPinned ? 'Unpin' : 'Pin'}</span>
            </button>
            <button
              type="button"
              onClick={startEdit}
              aria-label="Edit note"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-xs font-medium text-[var(--text-secondary)] active:bg-[var(--bg-surface-hover)]"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Edit</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTouchActionsOpen(false)
                onRequestDelete(note)
              }}
              aria-label="Delete note"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-xs font-medium text-[var(--danger)] active:bg-[var(--danger-soft)]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Delete</span>
            </button>
          </div>
        )}
      </div>

      {/* Touch-only subtle non-overlapping actions toggle */}
      {!isEditing && (
        <button
          type="button"
          onClick={() => setTouchActionsOpen((v) => !v)}
          aria-expanded={touchActionsOpen}
          aria-label="Toggle note actions"
          className={`hidden h-8 w-8 shrink-0 self-start items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors [@media(hover:none)]:inline-flex ${
            touchActionsOpen
              ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'active:bg-[var(--bg-surface-hover)]'
          }`}
        >
          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
        </button>
      )}

      {/* Desktop Quick Action Bar: visible on hover and focus-within only */}
      {!isEditing && (
        <div className="absolute -top-2.5 right-2 flex items-center gap-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5 opacity-0 shadow-[var(--shadow-sm)] transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:hidden">
          {note.content && (
            <button
              type="button"
              onClick={() => void copyNote()}
              aria-label="Copy note text"
              title="Copy text"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-[var(--success)]" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => void togglePinNote(note.id)}
            aria-label={note.isPinned ? 'Unpin note' : 'Pin note'}
            title={note.isPinned ? 'Unpin note' : 'Pin note'}
            className={`inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-surface-hover)] ${
              note.isPinned
                ? 'text-[var(--accent)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Pin className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={startEdit}
            aria-label="Edit note"
            title="Edit note"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onRequestDelete(note)}
            aria-label="Delete note"
            title="Delete note"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </article>
  )
}
