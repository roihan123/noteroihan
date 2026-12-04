import { useEffect, type RefObject } from 'react'
import { FileText, Paperclip, SendHorizontal, X } from 'lucide-react'
import type { Attachment, Channel } from '@/shared/types'
import { useVaultStore } from '@/store/useVaultStore'
import { formatBytes } from '@/utils/color'

const EMPTY_ATTACHMENTS: Attachment[] = []

interface NoteComposerProps {
  channel: Channel
  inputRef: RefObject<HTMLTextAreaElement | null>
}

export function NoteComposer({ channel, inputRef }: NoteComposerProps) {
  const draft = useVaultStore((s) => s.draftsByChannel[channel.id] ?? '')
  const staged = useVaultStore((s) => s.stagedByChannel[channel.id] ?? EMPTY_ATTACHMENTS)
  const setDraft = useVaultStore((s) => s.setDraft)
  const stageFilesFromDialog = useVaultStore((s) => s.stageFilesFromDialog)
  const stageBytes = useVaultStore((s) => s.stageBytes)
  const pasteClipboardImage = useVaultStore((s) => s.pasteClipboardImage)
  const removeStagedAttachment = useVaultStore((s) => s.removeStagedAttachment)
  const sendNote = useVaultStore((s) => s.sendNote)

  // Fallback auto-resize for WebViews without CSS `field-sizing: content`
  useEffect(() => {
    const el = inputRef.current
    if (!el) return
    if (typeof CSS !== 'undefined' && CSS.supports?.('field-sizing', 'content')) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`
  }, [draft, inputRef])

  const canSend = draft.trim().length > 0 || staged.length > 0
  const isCoarsePointer = (): boolean =>
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches

  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>): Promise<void> => {
    const files = Array.from(e.clipboardData.files)
    if (files.length > 0) {
      e.preventDefault()
      for (const file of files) {
        const buf = new Uint8Array(await file.arrayBuffer())
        await stageBytes(buf, file.name || `pasted-${Date.now()}.png`, file.type || undefined)
      }
      return
    }

    // Native Tauri OS clipboard image fallback (handles DIB bitmap screenshots where WebView omits files)
    const hasPlainText = e.clipboardData.getData('text/plain').length > 0
    if (e.clipboardData.types.includes('Files') || !hasPlainText) {
      const pasted = await pasteClipboardImage()
      if (pasted) {
        e.preventDefault()
      }
    }
  }

  return (
    <div className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 pt-2.5 pb-3 sm:px-6">
      <div className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-composer)] shadow-[var(--shadow-sm)] transition-colors focus-within:border-[var(--accent)]">
        {/* Staged Attachment Preview Chips */}
        {staged.length > 0 && (
          <div className="flex flex-wrap gap-2 border-b border-[var(--border-subtle)] px-3 py-2.5">
            {staged.map((att) => {
              const isImg = att.mimeType.startsWith('image/') && Boolean(att.mediaUrl)
              return (
                <div
                  key={att.id}
                  className="flex max-w-[220px] items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-1.5 pr-2"
                >
                  {isImg ? (
                    <img
                      src={att.mediaUrl}
                      alt={att.originalName}
                      className="h-9 w-9 shrink-0 rounded-md object-cover"
                    />
                  ) : (
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[var(--accent-soft)] text-[var(--accent)]">
                      <FileText className="h-4 w-4" aria-hidden="true" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-medium text-[var(--text-primary)]">
                      {att.originalName}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {formatBytes(att.sizeBytes)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void removeStagedAttachment(channel.id, att.id)}
                    aria-label={`Remove ${att.originalName}`}
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              )
            })}
          </div>
        )}

        {/* Composer Input Row */}
        <div className="flex items-end gap-2 px-2.5 py-2">
          <button
            type="button"
            onClick={() => void stageFilesFromDialog()}
            aria-label="Attach files"
            title="Attach files or images"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] sm:h-9 sm:w-9"
          >
            <Paperclip className="h-4 w-4" aria-hidden="true" />
          </button>

          <textarea
            ref={inputRef}
            rows={1}
            value={draft}
            onChange={(e) => setDraft(channel.id, e.target.value)}
            onPaste={(e) => void handlePaste(e)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !isCoarsePointer()) {
                e.preventDefault()
                if (e.nativeEvent.isComposing || e.keyCode === 229) return
                if (canSend) void sendNote()
              }
            }}
            placeholder={`Write a note in #${channel.name}...`}
            aria-label={`Write a note in ${channel.name}`}
            className="composer-textarea vault-scroll min-w-0 flex-1 self-center bg-transparent py-1.5 text-sm leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />

          <button
            type="button"
            disabled={!canSend}
            onClick={() => void sendNote()}
            aria-label="Send note"
            title="Send note (Enter)"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-35 sm:h-9 sm:w-9"
          >
            <SendHorizontal className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="mt-1.5 hidden w-full items-center justify-between px-1 text-[11px] text-[var(--text-muted)] sm:flex">
        <span>Enter to send · Shift+Enter for new line · Markdown supported</span>
        <span>Drop files or paste images (Ctrl+V)</span>
      </div>
    </div>
  )
}
