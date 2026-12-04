import { useEffect, useRef, useState } from 'react'
import { Settings } from 'lucide-react'
import { useVaultStore } from '@/store/useVaultStore'
import type { UserStatus } from '@/shared/types'

const STATUS_OPTIONS: { value: UserStatus; color: string; hint: string }[] = [
  { value: 'Online', color: 'bg-[var(--success)]', hint: 'Ready for notes' },
  { value: 'Idle', color: 'bg-[var(--warning)]', hint: 'Stepping away' },
  { value: 'Do Not Disturb', color: 'bg-[var(--danger)]', hint: 'Deep focus mode' }
]

export function ProfileBar() {
  const preferences = useVaultStore((s) => s.preferences)
  const updatePreference = useVaultStore((s) => s.updatePreference)
  const setSettingsOpen = useVaultStore((s) => s.setSettingsOpen)
  const setMobileDrawerOpen = useVaultStore((s) => s.setMobileDrawerOpen)

  const [menuOpen, setMenuOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    const onPointerDown = (e: MouseEvent): void => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setMenuOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [menuOpen])

  const activeStatus =
    STATUS_OPTIONS.find((s) => s.value === preferences.userStatus) ?? STATUS_OPTIONS[0]!

  return (
    <div
      ref={containerRef}
      className="relative shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-rail)]/55 px-2.5 py-2"
    >
      {menuOpen && (
        <div
          role="menu"
          aria-label="Set focus status"
          className="animate-surface-in absolute right-2 bottom-[calc(100%+8px)] left-2 z-30 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-1.5 shadow-[var(--shadow-md)]"
        >
          <div className="px-2.5 py-1.5 text-[11px] font-semibold tracking-wide text-[var(--text-muted)] uppercase">
            Focus Status
          </div>
          {STATUS_OPTIONS.map((item) => {
            const selected = item.value === preferences.userStatus
            return (
              <button
                key={item.value}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                onClick={() => {
                  void updatePreference('userStatus', item.value)
                  setMenuOpen(false)
                }}
                className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors ${
                  selected
                    ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${item.color}`} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium leading-tight">{item.value}</div>
                  <div className="truncate text-[11px] text-[var(--text-muted)]">{item.hint}</div>
                </div>
              </button>
            )
          })}
        </div>
      )}

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-1.5 py-1.5 text-left transition-colors hover:bg-[var(--bg-surface-hover)]"
        >
          <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-xs font-semibold text-[var(--accent-fg)]">
            <span>ME</span>
            <span
              aria-hidden="true"
              className={`absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-[var(--bg-sidebar)] ${activeStatus.color}`}
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold leading-tight text-[var(--text-primary)]">
              My Vault
            </div>
            <div className="truncate text-xs leading-tight text-[var(--text-muted)]">
              {preferences.userStatus}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setMobileDrawerOpen(false)
            setSettingsOpen(true)
          }}
          aria-label="Open appearance and app settings"
          title="Settings"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] sm:h-9 sm:w-9"
        >
          <Settings className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}
