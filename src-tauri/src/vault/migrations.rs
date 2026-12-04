use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

use chrono::Utc;
use rusqlite::{params, Connection};

use crate::error::AppResult;
use crate::media::{extract_legacy_file_urls, MediaVault};

/// Resolves the legacy Electron v1 database path (`%APPDATA%\noteroihan\noteroihan.db` on Windows).
#[cfg(not(any(target_os = "android", target_os = "ios")))]
pub fn legacy_electron_db_path() -> Option<PathBuf> {
    dirs::config_dir().map(|dir| dir.join("noteroihan").join("noteroihan.db"))
}

#[cfg(any(target_os = "android", target_os = "ios"))]
pub fn legacy_electron_db_path() -> Option<PathBuf> {
    None
}

/// Safely copies the legacy Electron database into the Tauri data directory on first launch,
/// leaving the original Electron directory completely untouched as a permanent backup.
/// Returns `true` if a legacy DB copy was performed.
pub fn import_legacy_db_if_needed(
    target_db_path: &Path,
    legacy_db_path: Option<&Path>,
) -> AppResult<bool> {
    if target_db_path.exists() {
        return Ok(false);
    }

    let Some(legacy_path) = legacy_db_path else {
        return Ok(false);
    };

    if !legacy_path.is_file() {
        return Ok(false);
    }

    if let Some(parent) = target_db_path.parent() {
        fs::create_dir_all(parent)?;
    }

    let stamp = Utc::now().format("%Y%m%dT%H%M%SZ");
    let backup_path = target_db_path.with_file_name(format!("noteroihan.pre-v2.{}.db.bak", stamp));
    fs::copy(legacy_path, &backup_path)?;
    fs::copy(legacy_path, target_db_path)?;

    Ok(true)
}

/// Configures SQLite pragmas for durability, concurrency, and referential integrity.
pub fn configure_pragmas(conn: &Connection) -> AppResult<()> {
    conn.execute_batch(
        "
        PRAGMA journal_mode = WAL;
        PRAGMA synchronous = NORMAL;
        PRAGMA foreign_keys = ON;
        PRAGMA busy_timeout = 5000;
        PRAGMA temp_store = MEMORY;
        ",
    )?;
    Ok(())
}

/// Runs all idempotent schema & legacy data migrations.
pub fn run_migrations(conn: &mut Connection, media_vault: &MediaVault) -> AppResult<()> {
    configure_pragmas(conn)?;

    conn.execute_batch(
        "
        CREATE TABLE IF NOT EXISTS schema_migrations (
            version INTEGER PRIMARY KEY,
            applied_at TEXT NOT NULL
        );
        ",
    )?;

    let applied = applied_versions(conn)?;

    if !applied.contains(&1) {
        migrate_v1_schema(conn)?;
    }

    if !applied.contains(&2) {
        migrate_v2_legacy_media(conn, media_vault)?;
    }

    Ok(())
}

fn applied_versions(conn: &Connection) -> AppResult<HashSet<i64>> {
    let mut stmt = conn.prepare("SELECT version FROM schema_migrations")?;
    let rows = stmt
        .query_map([], |row| row.get::<_, i64>(0))?
        .collect::<Result<HashSet<_>, _>>()?;
    Ok(rows)
}

fn table_exists(conn: &Connection, name: &str) -> AppResult<bool> {
    let count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = ?1",
        params![name],
        |row| row.get(0),
    )?;
    Ok(count > 0)
}

fn column_exists(conn: &Connection, table: &str, column: &str) -> AppResult<bool> {
    let mut stmt = conn.prepare(&format!("PRAGMA table_info({})", table))?;
    let cols = stmt
        .query_map([], |row| row.get::<_, String>(1))?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(cols.iter().any(|c| c == column))
}

/// Migration v1: Upgrades legacy v1 tables (or creates fresh tables) with ON DELETE CASCADE,
/// indexes, `attachments`, `preferences`, and SQLite FTS5 full-text search + triggers.
fn migrate_v1_schema(conn: &mut Connection) -> AppResult<()> {
    // Temporarily disable FK checks during table rebuild so existing rows preserve IDs cleanly.
    conn.execute_batch("PRAGMA foreign_keys = OFF;")?;

    let result: AppResult<()> = (|| {
        let tx = conn.transaction()?;

        let has_legacy_servers = table_exists(&tx, "servers")?;
        let has_legacy_channels = table_exists(&tx, "channels")?;
        let has_legacy_notes = table_exists(&tx, "notes")?;

        // 1. Rebuild or create `servers`
        tx.execute_batch(
            "
            CREATE TABLE servers_v2 (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                icon TEXT,
                position INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
            );
            ",
        )?;

        if has_legacy_servers {
            let has_pos = column_exists(&tx, "servers", "position")?;
            let has_created = column_exists(&tx, "servers", "created_at")?;
            let pos_expr = if has_pos { "COALESCE(position, id)" } else { "id" };
            let created_expr = if has_created {
                "COALESCE(created_at, strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))"
            } else {
                "strftime('%Y-%m-%dT%H:%M:%SZ', 'now')"
            };
            tx.execute_batch(&format!(
                "
                INSERT INTO servers_v2 (id, name, icon, position, created_at)
                SELECT id, COALESCE(NULLIF(TRIM(name), ''), 'Workspace'), icon, {pos_expr}, {created_expr}
                FROM servers;
                DROP TABLE servers;
                "
            ))?;
        }
        tx.execute_batch("ALTER TABLE servers_v2 RENAME TO servers;")?;

        // 2. Rebuild or create `channels` with ON DELETE CASCADE
        tx.execute_batch(
            "
            CREATE TABLE channels_v2 (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                server_id INTEGER NOT NULL,
                name TEXT NOT NULL,
                type TEXT NOT NULL DEFAULT 'text',
                position INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
                FOREIGN KEY(server_id) REFERENCES servers(id) ON DELETE CASCADE
            );
            ",
        )?;

        if has_legacy_channels {
            let has_pos = column_exists(&tx, "channels", "position")?;
            let has_created = column_exists(&tx, "channels", "created_at")?;
            let pos_expr = if has_pos {
                "COALESCE(c.position, c.id)"
            } else {
                "c.id"
            };
            let created_expr = if has_created {
                "COALESCE(c.created_at, strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))"
            } else {
                "strftime('%Y-%m-%dT%H:%M:%SZ', 'now')"
            };
            // Only copy channels whose parent server still exists (drops any pre-existing orphans safely).
            tx.execute_batch(&format!(
                "
                INSERT INTO channels_v2 (id, server_id, name, type, position, created_at)
                SELECT c.id, c.server_id, COALESCE(NULLIF(TRIM(c.name), ''), 'general'),
                       COALESCE(NULLIF(c.type, ''), 'text'), {pos_expr}, {created_expr}
                FROM channels c
                INNER JOIN servers s ON s.id = c.server_id;
                DROP TABLE channels;
                "
            ))?;
        }
        tx.execute_batch("ALTER TABLE channels_v2 RENAME TO channels;")?;

        // 3. Rebuild or create `notes` with ON DELETE CASCADE, `is_pinned`, `updated_at`
        tx.execute_batch(
            "
            CREATE TABLE notes_v2 (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                channel_id INTEGER NOT NULL,
                content TEXT NOT NULL DEFAULT '',
                media_path TEXT,
                timestamp TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
                updated_at TEXT,
                is_edited INTEGER NOT NULL DEFAULT 0,
                is_pinned INTEGER NOT NULL DEFAULT 0,
                FOREIGN KEY(channel_id) REFERENCES channels(id) ON DELETE CASCADE
            );
            ",
        )?;

        if has_legacy_notes {
            let has_pinned = column_exists(&tx, "notes", "is_pinned")?;
            let has_updated = column_exists(&tx, "notes", "updated_at")?;
            let pinned_expr = if has_pinned {
                "COALESCE(n.is_pinned, 0)"
            } else {
                "0"
            };
            let updated_expr = if has_updated { "n.updated_at" } else { "NULL" };

            // Normalize legacy SQLite `YYYY-MM-DD HH:MM:SS` timestamps into ISO-8601 UTC `YYYY-MM-DDTHH:MM:SSZ`
            tx.execute_batch(&format!(
                "
                INSERT INTO notes_v2 (id, channel_id, content, media_path, timestamp, updated_at, is_edited, is_pinned)
                SELECT
                    n.id,
                    n.channel_id,
                    COALESCE(n.content, ''),
                    n.media_path,
                    CASE
                        WHEN n.timestamp IS NULL OR TRIM(n.timestamp) = '' THEN strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
                        WHEN instr(n.timestamp, 'T') > 0 THEN n.timestamp
                        ELSE replace(n.timestamp, ' ', 'T') || 'Z'
                    END,
                    {updated_expr},
                    COALESCE(n.is_edited, 0),
                    {pinned_expr}
                FROM notes n
                INNER JOIN channels c ON c.id = n.channel_id;
                DROP TABLE notes;
                "
            ))?;
        }
        tx.execute_batch("ALTER TABLE notes_v2 RENAME TO notes;")?;

        // 4. Managed attachments table
        tx.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS attachments (
                id TEXT PRIMARY KEY,
                note_id INTEGER,
                original_name TEXT NOT NULL,
                stored_name TEXT NOT NULL,
                mime_type TEXT NOT NULL,
                size_bytes INTEGER NOT NULL,
                sha256 TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
                FOREIGN KEY(note_id) REFERENCES notes(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS preferences (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );

            -- Performance indexes
            CREATE INDEX IF NOT EXISTS idx_servers_position ON servers(position, id);
            CREATE INDEX IF NOT EXISTS idx_channels_server_pos ON channels(server_id, position, id);
            CREATE INDEX IF NOT EXISTS idx_notes_channel_ts ON notes(channel_id, timestamp, id);
            CREATE INDEX IF NOT EXISTS idx_notes_pinned ON notes(channel_id, is_pinned, timestamp);
            CREATE INDEX IF NOT EXISTS idx_attachments_note ON attachments(note_id);
            CREATE INDEX IF NOT EXISTS idx_attachments_stored ON attachments(stored_name);

            -- SQLite FTS5 full-text search index + triggers
            DROP TRIGGER IF EXISTS notes_ai;
            DROP TRIGGER IF EXISTS notes_ad;
            DROP TRIGGER IF EXISTS notes_au;
            DROP TABLE IF EXISTS notes_fts;

            CREATE VIRTUAL TABLE notes_fts USING fts5(
                content,
                content='notes',
                content_rowid='id',
                tokenize='unicode61'
            );

            INSERT INTO notes_fts(rowid, content) SELECT id, content FROM notes;

            CREATE TRIGGER notes_ai AFTER INSERT ON notes BEGIN
                INSERT INTO notes_fts(rowid, content) VALUES (new.id, new.content);
            END;

            CREATE TRIGGER notes_ad AFTER DELETE ON notes BEGIN
                INSERT INTO notes_fts(notes_fts, rowid, content) VALUES('delete', old.id, old.content);
            END;

            CREATE TRIGGER notes_au AFTER UPDATE OF content ON notes BEGIN
                INSERT INTO notes_fts(notes_fts, rowid, content) VALUES('delete', old.id, old.content);
                INSERT INTO notes_fts(rowid, content) VALUES (new.id, new.content);
            END;
            ",
        )?;

        let now = Utc::now().to_rfc3339();
        tx.execute(
            "INSERT INTO schema_migrations (version, applied_at) VALUES (?1, ?2)",
            params![1, now],
        )?;

        tx.commit()?;
        Ok(())
    })();

    // Always restore foreign_keys = ON regardless of error
    let _ = conn.execute_batch("PRAGMA foreign_keys = ON;");
    result
}

/// Migration v2: Imports legacy `file:///` links inside `notes.content` (and `notes.media_path`
/// / `servers.icon` paths) into `MediaVault` and normalizes them into the `attachments` table.
fn migrate_v2_legacy_media(conn: &mut Connection, media_vault: &MediaVault) -> AppResult<()> {
    let tx = conn.transaction()?;

    // 1. Migrate any legacy server icons that point to absolute file paths
    let legacy_icons: Vec<(i64, String)> = {
        let mut stmt = tx.prepare(
            "SELECT id, icon FROM servers WHERE icon IS NOT NULL AND TRIM(icon) != ''",
        )?;
        let rows = stmt
            .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))?
            .collect::<Result<Vec<_>, _>>()?;
        rows
    };

    for (server_id, raw_icon) in legacy_icons {
        // Already managed if it resolves safely inside MediaVault
        if media_vault.resolve_safe_path(&raw_icon).is_ok() {
            continue;
        }
        let path = PathBuf::from(&raw_icon);
        if path.is_file() {
            if let Ok(stored) = media_vault.ingest_file(&path) {
                tx.execute(
                    "UPDATE servers SET icon = ?1 WHERE id = ?2",
                    params![stored.stored_name, server_id],
                )?;
                continue;
            }
        }
        // Missing legacy icon path: clear so UI falls back cleanly to workspace initials
        tx.execute(
            "UPDATE servers SET icon = NULL WHERE id = ?1",
            params![server_id],
        )?;
    }

    // 2. Migrate legacy `file:///` URLs embedded inside `notes.content` and optional `media_path`
    let candidate_notes: Vec<(i64, String, Option<String>)> = {
        let mut stmt = tx.prepare(
            "SELECT id, content, media_path FROM notes
             WHERE content LIKE '%file://%'
                OR (media_path IS NOT NULL AND TRIM(media_path) != '')",
        )?;
        let rows = stmt
            .query_map([], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)))?
            .collect::<Result<Vec<_>, _>>()?;
        rows
    };

    let now = Utc::now().to_rfc3339();

    for (note_id, content, media_path) in candidate_notes {
        let (mut cleaned_text, extracted) = extract_legacy_file_urls(&content);
        let mut missing_urls = Vec::new();
        let mut migrated_any = false;

        for (raw_url, path) in extracted {
            if path.is_file() {
                if let Ok(stored) = media_vault.ingest_file(&path) {
                    let att_id = uuid::Uuid::new_v4().to_string();
                    tx.execute(
                        "INSERT INTO attachments (id, note_id, original_name, stored_name, mime_type, size_bytes, sha256, created_at)
                         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
                        params![
                            att_id,
                            note_id,
                            stored.original_name,
                            stored.stored_name,
                            stored.mime_type,
                            stored.size_bytes,
                            stored.sha256,
                            now
                        ],
                    )?;
                    migrated_any = true;
                    continue;
                }
            }
            // Source file no longer exists on disk: retain path so zero text is ever lost.
            missing_urls.push(raw_url);
        }

        if let Some(mp) = media_path.filter(|s| !s.trim().is_empty()) {
            let path = PathBuf::from(&mp);
            if path.is_file() {
                if let Ok(stored) = media_vault.ingest_file(&path) {
                    let att_id = uuid::Uuid::new_v4().to_string();
                    tx.execute(
                        "INSERT INTO attachments (id, note_id, original_name, stored_name, mime_type, size_bytes, sha256, created_at)
                         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
                        params![
                            att_id,
                            note_id,
                            stored.original_name,
                            stored.stored_name,
                            stored.mime_type,
                            stored.size_bytes,
                            stored.sha256,
                            now
                        ],
                    )?;
                    migrated_any = true;
                }
            }
        }

        if !missing_urls.is_empty() {
            let suffix = missing_urls.join("\n");
            if cleaned_text.is_empty() {
                cleaned_text = suffix;
            } else {
                cleaned_text = format!("{}\n{}", cleaned_text, suffix);
            }
        }

        if migrated_any {
            tx.execute(
                "UPDATE notes SET content = ?1, media_path = NULL WHERE id = ?2",
                params![cleaned_text, note_id],
            )?;
        }
    }

    tx.execute(
        "INSERT INTO schema_migrations (version, applied_at) VALUES (?1, ?2)",
        params![2, now],
    )?;

    tx.commit()?;
    Ok(())
}
