import { useEffect, useState } from 'react'
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import { useVaultStore } from '@/store/useVaultStore'
import type { ToastItem } from '@/shared/types'

function ToastCard({ toast }: { toast: ToastItem }) {
  const dismissToast = useVaultStore((s) => s.dismissToast)
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    if (paused) return
    const ms = toast.kind === 'error' ? 6500 : 3800
    const timer = window.setTimeout(() => dismissToast(toast.id), ms)
    return () => window.clearTimeout(timer)
  }, [dismissToast, paused, toast.id, toast.kind])

  const Icon = toast.kind === 'error' ? AlertCircle : toast.kind === 'success' ? CheckCircle2 : Info
  const iconColor =
    toast.kind === 'error'
      ? 'text-[var(--danger)]'
      : toast.kind === 'success'
        ? 'text-[var(--success)]'
        : 'text-[var(--accent)]'

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="animate-surface-in pointer-events-auto flex w-[min(360px,calc(100vw-24px))] items-start gap-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] shadow-[var(--shadow-md)]"
    >
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} aria-hidden="true" />
      <p className="flex-1 leading-snug break-words">{toast.message}</p>
      <button
        type="button"
        onClick={() => dismissToast(toast.id)}
        aria-label="Dismiss notification"
        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  )
}

export function ToastRegion() {
  const toasts = useVaultStore((s) => s.toasts)
  const latest = toasts[toasts.length - 1]

  return (
    <>
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {latest?.message ?? ''}
      </div>
      {toasts.length > 0 && (
        <div
          role="region"
          aria-label="Notifications"
          className="pointer-events-none fixed right-3 bottom-4 z-50 flex flex-col gap-2"
        >
          {toasts.map((toast) => (
            <ToastCard key={toast.id} toast={toast} />
          ))}
        </div>
      )}
    </>
  )
}
