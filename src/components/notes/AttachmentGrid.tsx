import { ExternalLink, FileText, Film, Maximize2, Music } from 'lucide-react'
import type { Attachment } from '@/shared/types'
import { useVaultStore } from '@/store/useVaultStore'
import { getVaultClient } from '@/shared/vaultClient'
import { formatBytes } from '@/utils/color'

interface AttachmentGridProps {
  attachments: Attachment[]
}

export function AttachmentGrid({ attachments }: AttachmentGridProps) {
  const setLightboxAttachment = useVaultStore((s) => s.setLightboxAttachment)

  if (attachments.length === 0) return null

  return (
    <div className="mt-2 flex flex-wrap gap-2.5">
      {attachments.map((att) => {
        const isImage = att.mimeType.startsWith('image/') && Boolean(att.mediaUrl)
        const isVideo = att.mimeType.startsWith('video/') && Boolean(att.mediaUrl)
        const isAudio = att.mimeType.startsWith('audio/') && Boolean(att.mediaUrl)

        if (isImage) {
          return (
            <button
              key={att.id}
              type="button"
              onClick={() => setLightboxAttachment(att)}
              aria-label={`Zoom image ${att.originalName}`}
              className="group relative inline-flex w-fit max-w-[min(480px,100%)] overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-code)] text-left shadow-[var(--shadow-sm)] transition-colors hover:border-[var(--border-strong)]"
            >
              <img
                src={att.mediaUrl}
                alt={att.originalName}
                loading="lazy"
                decoding="async"
                className="block h-auto max-h-80 max-w-full"
              />
              <span className="pointer-events-none absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-md bg-black/65 px-2 py-1 text-[11px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                <Maximize2 className="h-3 w-3" aria-hidden="true" />
                <span>Zoom</span>
              </span>
            </button>
          )
        }

        if (isVideo) {
          return (
            <div
              key={att.id}
              className="w-full max-w-md overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 shadow-[var(--shadow-sm)]"
            >
              <div className="mb-1.5 flex items-center gap-2 px-1 text-xs text-[var(--text-secondary)]">
                <Film className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                <span className="truncate font-medium">{att.originalName}</span>
                <span className="shrink-0 text-[var(--text-muted)]">
                  {formatBytes(att.sizeBytes)}
                </span>
              </div>
              <video
                src={att.mediaUrl}
                controls
                preload="metadata"
                className="max-h-72 w-full rounded-lg bg-black"
              />
            </div>
          )
        }

        if (isAudio) {
          return (
            <div
              key={att.id}
              className="flex w-full max-w-sm flex-col gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 shadow-[var(--shadow-sm)]"
            >
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                  <Music className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-[var(--text-primary)]">
                    {att.originalName}
                  </div>
                  <div className="text-xs text-[var(--text-muted)]">
                    {formatBytes(att.sizeBytes)}
                  </div>
                </div>
              </div>
              <audio src={att.mediaUrl} controls preload="metadata" className="h-9 w-full" />
            </div>
          )
        }

        return (
          <div
            key={att.id}
            className="flex max-w-full items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 shadow-[var(--shadow-sm)]"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
              <FileText className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium text-[var(--text-primary)]">
                {att.originalName}
              </div>
              <div className="text-xs text-[var(--text-muted)]">{formatBytes(att.sizeBytes)}</div>
            </div>
            <button
              type="button"
              onClick={() => void getVaultClient().openManagedMedia(att)}
              aria-label={`Open ${att.originalName}`}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-hover)]"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Open</span>
            </button>
          </div>
        )
      })}
    </div>
  )
}
