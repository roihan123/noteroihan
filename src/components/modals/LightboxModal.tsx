import { ExternalLink, X } from 'lucide-react'
import { useVaultStore } from '@/store/useVaultStore'
import { getVaultClient } from '@/shared/vaultClient'
import { formatBytes } from '@/utils/color'
import { ModalDialog } from '@/components/ui/ModalDialog'

export function LightboxModal() {
  const attachment = useVaultStore((s) => s.lightboxAttachment)
  const setLightboxAttachment = useVaultStore((s) => s.setLightboxAttachment)

  return (
    <ModalDialog
      open={attachment !== null}
      title={attachment?.originalName ?? 'Image preview'}
      hideHeader
      onClose={() => setLightboxAttachment(null)}
      maxWidthClass="w-[min(960px,calc(100vw-24px))]"
    >
      {attachment && (
        <div className="flex max-h-[90dvh] flex-col bg-[var(--bg-elevated)]">
          <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-4 py-2.5">
            <div className="min-w-0">
              <div className="truncate text-sm font-medium text-[var(--text-primary)]">
                {attachment.originalName}
              </div>
              <div className="text-xs text-[var(--text-muted)]">
                {formatBytes(attachment.sizeBytes)}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void getVaultClient().openManagedMedia(attachment)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-hover)]"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                Open
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => setLightboxAttachment(null)}
                aria-label="Close image preview"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-black/80 p-4">
            <img
              src={attachment.mediaUrl}
              alt={attachment.originalName}
              className="max-h-[78dvh] max-w-full rounded-md object-contain"
            />
          </div>
        </div>
      )}
    </ModalDialog>
  )
}
