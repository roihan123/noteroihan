import { ModalDialog } from './ModalDialog'

interface ConfirmDialogProps {
  open: boolean
  title: string
  description: string
  confirmLabel: string
  destructive?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  destructive = true,
  onConfirm,
  onCancel
}: ConfirmDialogProps) {
  return (
    <ModalDialog
      open={open}
      title={title}
      onClose={onCancel}
      maxWidthClass="w-[min(420px,calc(100vw-24px))]"
    >
      <div className="px-5 py-4">
        <p className="text-sm leading-relaxed text-[var(--text-secondary)]">{description}</p>
      </div>
      <div className="flex items-center justify-end gap-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-5 py-3">
        <button
          type="button"
          autoFocus
          onClick={onCancel}
          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-hover)]"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className={
            destructive
              ? 'rounded-lg bg-[var(--danger)] px-3.5 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90'
              : 'rounded-lg bg-[var(--accent)] px-3.5 py-2 text-sm font-medium text-[var(--accent-fg)] transition-opacity hover:opacity-90'
          }
        >
          {confirmLabel}
        </button>
      </div>
    </ModalDialog>
  )
}
