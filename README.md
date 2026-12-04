# Noteroihan

A fast, local-first, Discord-style personal notes desktop & Android app built with **Rust + Tauri v2 + SQLite (WAL & FTS5)** and **React 19 + TypeScript + Tailwind CSS v4**.

## Downloads (v2.0.0)

| Platform | File | Size | Install |
|---|---|---|---|
| **Windows (x64)** | [Noteroihan_2.0.0_x64-setup.exe](https://github.com/roihan123/noteroihan/raw/main/releases/Noteroihan_2.0.0_x64-setup.exe) | 3.26 MB | Run the installer (automatically imports legacy v1 data safely) |
| **Android (ARM64, Android 7.0+)** | [Noteroihan-2.0.0-arm64.apk](https://github.com/roihan123/noteroihan/raw/main/releases/Noteroihan-2.0.0-arm64.apk) | 15.70 MB | Download on phone, tap to install, and allow **Install unknown apps** |

> Both apps run locally/offline on-device with their own SQLite database and media vault.

## Highlights

- **Workspaces & `#channels`**: Organize thoughts, snippets, and files into workspaces (with custom icons) and `#channels`.
- **Calm, Modern Note Stream**: Grouped consecutive notes (5-minute window), `Today`/`Yesterday` date dividers, inline editing, pinning + pinned-only filter, and custom accessible dialogs.
- **Markdown & Code Blocks**: Headings (`#`–`###`), bold, italic, strikethrough, checklists, blockquotes, safe external links (`http`/`https`/`mailto`), and fenced code blocks with one-click Copy.
- **Multi-Line Composer & Managed Attachments**: Auto-growing composer (`Enter` to send, `Shift+Enter` for newline), per-channel unsent drafts, native OS drag-and-drop, file picker, and clipboard screenshot paste (`Ctrl+V`) with removable preview chips before sending.
- **Content-Addressed Media Vault**: Attachments and workspace icons are stored by SHA-256 hash under `<appData>/media/` (automatic deduplication + orphan garbage collection on delete/startup) and served via a strict custom `nmedia://` protocol with HTTP Range streaming for audio/video and click-to-zoom image lightbox.
- **Instant Search (`Ctrl+K`)**: In-channel filtering with highlighted matches plus a global **SQLite FTS5** quick switcher across every workspace and channel.
- **Markdown Export**: Export any channel or an entire workspace to `.md` files with bundled assets.
- **System Tray**: Optional minimize-to-tray with `Show Noteroihan`, `New Quick Note`, and `Quit`.
- **Themes & Responsive Layout**: **Slate Dark**, **AMOLED Black**, and **Daylight Paper** with dynamic WCAG-contrast accent colors, font size presets, collapsible desktop sidebar (`Ctrl+\`), and a slide-over navigation drawer on narrow split-screen and mobile widths.
- **Zero-Data-Loss Migration**: First launch automatically imports a safe copy of legacy Electron v1 `noteroihan.db` (plus a timestamped `.pre-v2.*.db.bak` snapshot) and migrates embedded `file:///` attachments while leaving the old folder untouched.

## Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl + K` | Open Quick Switcher & global FTS5 search |
| `Ctrl + \` | Toggle desktop channel sidebar |
| `Enter` | Send note / save inline edit |
| `Shift + Enter` | Insert new line in composer or inline edit |
| `Ctrl + V` | Stage clipboard screenshot as attachment |
| `Esc` | Close active dialog/drawer or cancel edit |

## Tech Stack & Project Layout

```text
noteroihan/
├── src-tauri/                  # Rust + Tauri v2 backend
│   └── src/
│       ├── lib.rs              # App bootstrap, nmedia:// protocol, system tray
│       ├── commands.rs         # Validated async Tauri IPC commands
│       ├── vault/              # SQLite WAL + migrations + FTS5 search + Markdown export
│       └── media/              # Content-addressed SHA-256 MediaVault & safe path checks
└── src/                        # React 19 + TypeScript + Tailwind CSS v4 frontend
    ├── shared/                 # Strict domain types, VaultClient seam & adapters
    ├── store/                  # Zustand state (drafts, race-safe fetches, preferences)
    ├── styles/                 # Semantic CSS tokens (Dark, AMOLED, Light, dynamic accent)
    ├── utils/                  # Pure Markdown parser, note grouping, contrast helpers
    └── components/             # Layout, NoteStream/Composer, native <dialog> modals & UI
```

## Local Data Location

- **Windows**: `%APPDATA%\com.noteroihan.notes\` (`noteroihan.db`, `media/`, and `.pre-v2.*.db.bak` if migrated)
- **macOS**: `~/Library/Application Support/com.noteroihan.notes/`
- **Linux**: `~/.local/share/com.noteroihan.notes/`
- **Android**: app-private storage under `com.noteroihan.notes` (`noteroihan.db` and `media/`)

Legacy Electron v1 data (`%APPDATA%\noteroihan\` on Windows) is never modified or deleted during migration.

## Prerequisites

- **Node.js** 20+
- **Rust** stable toolchain (`rustup`, `rustc`, `cargo`)
- **Windows**: Microsoft C++ Build Tools (MSVC) and Edge WebView2 Runtime
- **Android APK (optional)**: Android SDK, NDK, JDK 21 (e.g. Android Studio JBR), and `rustup target add aarch64-linux-android`

## Setup & Commands

```bash
# Install frontend dependencies
npm install

# Run full desktop app in development (Rust + React HMR)
npm run tauri:dev

# Run browser-only UI preview (uses lazy-loaded in-memory sample adapter)
npm run dev

# Format source files with Prettier
npm run format

# Run full check suite (TypeScript, ESLint, Vitest, Rust cargo test)
npm run check:all

# Run Rust linter with warnings as errors
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings

# Build production desktop executable and installers (MSI + NSIS on Windows)
npm run tauri:build

# Build Android ARM64 release APK (sign with apksigner before sideloading)
npm run android:build
```

Production Windows bundles are written to `src-tauri/target/release/bundle/`. Android APKs are written to `src-tauri/gen/android/app/build/outputs/apk/universal/release/` (sign the unsigned release APK with Android SDK `apksigner` before sideloading on a device).
