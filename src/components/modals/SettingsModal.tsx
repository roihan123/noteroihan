import { Check, Keyboard, Monitor, Palette } from 'lucide-react'
import { useState } from 'react'
import { useVaultStore } from '@/store/useVaultStore'
import { ACCENT_PRESETS, FONT_SIZE_PRESETS, type ThemeMode } from '@/shared/types'
import { ModalDialog } from '@/components/ui/ModalDialog'

const THEME_CARDS: {
  id: ThemeMode
  label: string
  description: string
  rail: string
  sidebar: string
  canvas: string
  text: string
}[] = [
  {
    id: 'dark',
    label: 'Slate Dark',
    description: 'Balanced charcoal for low-glare writing',
    rail: '#101216',
    sidebar: '#16181e',
    canvas: '#1c1f26',
    text: '#eceff4'
  },
  {
    id: 'black',
    label: 'AMOLED Black',
    description: 'True black canvas with crisp hairlines',
    rail: '#000000',
    sidebar: '#060608',
    canvas: '#000000',
    text: '#f5f5f7'
  },
  {
    id: 'light',
    label: 'Daylight Paper',
    description: 'Warm paper surface with deep ink contrast',
    rail: '#e9e9e3',
    sidebar: '#f3f3ee',
    canvas: '#fafaf7',
    text: '#18181b'
  }
]

const SHORTCUTS = [
  { keys: 'Ctrl + K', action: 'Quick switcher & global search' },
  { keys: 'Ctrl + \\', action: 'Toggle sidebar' },
  { keys: 'Enter', action: 'Send note' },
  { keys: 'Shift + Enter', action: 'Insert new line in composer' },
  { keys: 'Ctrl + V', action: 'Stage screenshot from clipboard' },
  { keys: 'Esc', action: 'Close dialog or cancel edit' }
]

export function SettingsModal() {
  const open = useVaultStore((s) => s.isSettingsOpen)
  const setOpen = useVaultStore((s) => s.setSettingsOpen)
  const preferences = useVaultStore((s) => s.preferences)
  const updatePreference = useVaultStore((s) => s.updatePreference)

  const [tab, setTab] = useState<'appearance' | 'desktop' | 'shortcuts'>('appearance')

  return (
    <ModalDialog
      open={open}
      title="Settings"
      onClose={() => setOpen(false)}
      maxWidthClass="w-[min(720px,calc(100vw-24px))]"
    >
      <div className="flex max-h-[min(78dvh,620px)] flex-col md:flex-row">
        {/* Responsive Settings Nav: horizontal tabs on mobile/compact, vertical rail on desktop */}
        <nav
          aria-label="Settings sections"
          className="flex shrink-0 gap-1 overflow-x-auto border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-2.5 md:w-48 md:flex-col md:border-r md:border-b-0"
        >
          {[
            { id: 'appearance' as const, label: 'Appearance', icon: Palette },
            { id: 'desktop' as const, label: 'Desktop & Tray', icon: Monitor },
            { id: 'shortcuts' as const, label: 'Shortcuts', icon: Keyboard }
          ].map((item) => {
            const Icon = item.icon
            const active = tab === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon
                  className={`h-4 w-4 ${active ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'}`}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </button>
            )
          })}
        </nav>

        {/* Settings Panel Content */}
        <div className="vault-scroll min-h-0 flex-1 overflow-y-auto p-5">
          {tab === 'appearance' && (
            <div className="space-y-6">
              <section>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">Theme</h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Every surface, border, and scrollbar updates cleanly with WCAG AA contrast.
                </p>
                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {THEME_CARDS.map((card) => {
                    const selected = preferences.theme === card.id
                    return (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() => void updatePreference('theme', card.id)}
                        aria-pressed={selected}
                        className={`flex flex-col rounded-xl border p-2.5 text-left transition-all ${
                          selected
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <div className="mb-2 flex h-12 w-full overflow-hidden rounded-lg border border-black/15">
                          <div className="w-3" style={{ backgroundColor: card.rail }} />
                          <div className="w-8" style={{ backgroundColor: card.sidebar }} />
                          <div
                            className="flex flex-1 flex-col justify-center gap-1.5 px-2"
                            style={{ backgroundColor: card.canvas }}
                          >
                            <div
                              className="h-1.5 w-3/4 rounded-full opacity-80"
                              style={{ backgroundColor: card.text }}
                            />
                            <div
                              className="h-1.5 w-1/2 rounded-full opacity-35"
                              style={{ backgroundColor: card.text }}
                            />
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-semibold text-[var(--text-primary)]">
                            {card.label}
                          </span>
                          {selected && (
                            <Check
                              className="h-3.5 w-3.5 text-[var(--accent)]"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                        <span className="mt-0.5 text-[11px] leading-snug text-[var(--text-muted)]">
                          {card.description}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </section>

              <section className="border-t border-[var(--border-subtle)] pt-5">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">Accent Color</h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Applied to active workspaces, buttons, links, selections, and focus rings.
                </p>
                <div className="mt-3 flex flex-wrap gap-2.5">
                  {ACCENT_PRESETS.map((preset) => {
                    const selected =
                      preferences.accentColor.toLowerCase() === preset.hex.toLowerCase()
                    return (
                      <button
                        key={preset.hex}
                        type="button"
                        onClick={() => void updatePreference('accentColor', preset.hex)}
                        aria-label={`Accent color ${preset.name}`}
                        aria-pressed={selected}
                        title={preset.name}
                        className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-all ${
                          selected
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <span
                          className="h-3.5 w-3.5 rounded-full"
                          style={{ backgroundColor: preset.hex }}
                          aria-hidden="true"
                        />
                        <span>{preset.name}</span>
                      </button>
                    )
                  })}
                </div>
              </section>

              <section className="border-t border-[var(--border-subtle)] pt-5">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">Note Font Size</h2>
                <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {FONT_SIZE_PRESETS.map((size) => {
                    const selected = preferences.fontSize === size.value
                    return (
                      <button
                        key={size.value}
                        type="button"
                        onClick={() => void updatePreference('fontSize', size.value)}
                        aria-pressed={selected}
                        className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                          selected
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]'
                        }`}
                      >
                        {size.label}
                      </button>
                    )
                  })}
                </div>
              </section>
            </div>
          )}

          {tab === 'desktop' && (
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    Minimize to System Tray
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                    Closing the window keeps Noteroihan running silently in the system tray for
                    instant quick-capture. Right-click the tray icon and choose Quit to exit fully.
                  </p>
                </div>
                <label className="relative inline-flex shrink-0 cursor-pointer items-center">
                  <input
                    type="checkbox"
                    checked={preferences.minimizeToTray}
                    onChange={(e) => void updatePreference('minimizeToTray', e.target.checked)}
                    aria-label="Minimize to system tray when closing window"
                    className="h-5 w-5 rounded border-[var(--border-strong)] accent-[var(--accent)]"
                  />
                </label>
              </div>

              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-4 text-xs leading-relaxed text-[var(--text-secondary)]">
                <div className="font-semibold text-[var(--text-primary)]">
                  Local-First Rust + SQLite Vault
                </div>
                <p className="mt-1 text-[var(--text-muted)]">
                  All notes, preferences, and content-addressed attachments live locally on your
                  machine with WAL durability and SQLite FTS5 indexing. Legacy Electron v1 notes are
                  imported via a safe copy, keeping your original folder untouched as a backup.
                </p>
              </div>
            </div>
          )}

          {tab === 'shortcuts' && (
            <div className="space-y-2">
              {SHORTCUTS.map((sc) => (
                <div
                  key={sc.keys}
                  className="flex items-center justify-between gap-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm"
                >
                  <span className="text-[var(--text-secondary)]">{sc.action}</span>
                  <kbd className="rounded-md border border-[var(--border-strong)] bg-[var(--bg-sidebar)] px-2 py-0.5 font-mono text-xs text-[var(--text-primary)]">
                    {sc.keys}
                  </kbd>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </ModalDialog>
  )
}
