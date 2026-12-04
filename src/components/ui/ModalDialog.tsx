import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

interface ModalDialogProps {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  maxWidthClass?: string
  hideHeader?: boolean
  ariaLabel?: string
}

/**
 * Native top-layer <dialog> modal following Modern Web Guidance:
 * - No redundant role="dialog" / aria-modal
 * - Native Esc handling, inert backdrop, and focus return
 * - Safe pointerdown+pointerup outside click light-dismiss
 */
export function ModalDialog({
  open,
  title,
  onClose,
  children,
  maxWidthClass = 'w-[min(460px,calc(100vw-24px))]',
  hideHeader = false,
  ariaLabel
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = `dialog-title-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (open && !dialog.open) {
      dialog.showModal()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    let pressedOutside = false
    const isOutside = (e: PointerEvent): boolean => {
      const rect = dialog.getBoundingClientRect()
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      )
    }

    const onPointerDown = (e: PointerEvent): void => {
      pressedOutside = isOutside(e)
    }
    const onPointerUp = (e: PointerEvent): void => {
      if (pressedOutside && isOutside(e)) {
        dialog.close()
      }
      pressedOutside = false
    }
    const onNativeClose = (): void => {
      dialog.returnValue = ''
      onClose()
    }

    dialog.addEventListener('pointerdown', onPointerDown)
    dialog.addEventListener('pointerup', onPointerUp)
    dialog.addEventListener('close', onNativeClose)
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown)
      dialog.removeEventListener('pointerup', onPointerUp)
      dialog.removeEventListener('close', onNativeClose)
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <dialog
      ref={dialogRef}
      className="vault-dialog"
      aria-labelledby={hideHeader ? undefined : titleId}
      aria-label={hideHeader ? (ariaLabel ?? title) : undefined}
    >
      <div
        className={`${maxWidthClass} animate-surface-in rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-[var(--shadow-lg)] overflow-hidden`}
      >
        {!hideHeader && (
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
            <h1 id={titleId} className="text-base font-semibold tracking-[-0.01em]">
              {title}
            </h1>
            <button
              type="button"
              onClick={onClose}
              aria-label={`Close ${title}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
        {children}
      </div>
    </dialog>
  )
}
