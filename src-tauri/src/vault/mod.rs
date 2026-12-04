pub mod export;
pub mod migrations;

use std::collections::{HashMap, HashSet};
use std::path::Path;
use std::sync::Mutex;

use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};

use crate::error::{AppError, AppResult};
use crate::media::{MediaVault, StoredMedia};
use crate::models::{
    Attachment, BootstrapPayload, Channel, ExportResult, Note, Preferences, SearchResult, Workspace,
};

/// Deep Module owning SQLite persistence, migrations, FTS5 search, preferences,
/// attachment lifecycle + orphan garbage collection, and Markdown export.
pub struct VaultStore {
    conn: Mutex<Connection>,
    media: MediaVault,
    migrated_from_legacy: bool,
}

impl VaultStore {
    /// Opens (or initializes) a VaultStore at `db_path`, importing a safe copy of `legacy_db_path`
    /// on first launch if present, and executing all pending idempotent migrations.
    pub fn open(
        db_path: &Path,
        media_dir: &Path,
        legacy_db_path: Option<&Path>,
    ) -> AppResult<Self> {
        let media = MediaVault::new(media_dir.to_path_buf())?;
        let migrated_from_legacy =
            migrations::import_legacy_db_if_needed(db_path, legacy_db_path)?;

        let mut conn = Connection::open(db_path)?;
        migrations::run_migrations(&mut conn, &media)?;

        let store = Self {
            conn: Mutex::new(conn),
            media,
            migrated_from_legacy,
        };
        store.cleanup_abandoned_staged_attachments()?;
        store.ensure_default_workspace()?;
        Ok(store)
    }

    /// Removes abandoned staged attachments (`note_id IS NULL`) left behind by prior sessions.
    fn cleanup_abandoned_staged_attachments(&self) -> AppResult<()> {
        let orphans: Vec<String>;
        {
            let mut conn = self.lock_conn()?;
            let tx = conn.transaction()?;
            let candidates: Vec<String> = {
                let mut stmt = tx.prepare(
                    "SELECT stored_name FROM attachments WHERE note_id IS NULL",
                )?;
                let rows = stmt
                    .query_map([], |r| r.get::<_, String>(0))?
                    .collect::<Result<Vec<_>, _>>()?;
                rows
            };
            if candidates.is_empty() {
                return Ok(());
            }
            tx.execute("DELETE FROM attachments WHERE note_id IS NULL", [])?;
            orphans = find_unreferenced_media(&tx, &candidates)?;
            tx.commit()?;
        }
        if !orphans.is_empty() {
            self.media.remove_files(&orphans);
        }
        Ok(())
    }

    pub fn media(&self) -> &MediaVault {
        &self.media
    }

    pub fn migrated_from_legacy(&self) -> bool {
        self.migrated_from_legacy
    }

    fn lock_conn(&self) -> AppResult<std::sync::MutexGuard<'_, Connection>> {
        self.conn
            .lock()
            .map_err(|_| AppError::Internal("Database lock poisoned".to_string()))
    }

    fn ensure_default_workspace(&self) -> AppResult<()> {
        let count: i64 = {
            let conn = self.lock_conn()?;
            conn.query_row("SELECT COUNT(*) FROM servers", [], |row| row.get(0))?
        };
        if count == 0 {
            let ws = self.create_workspace("Home")?;
            let _ = self.create_channel(ws.id, "general")?;
        }
        Ok(())
    }

    pub fn bootstrap(&self) -> AppResult<BootstrapPayload> {
        let workspaces = self.list_workspaces()?;
        let preferences = self.get_preferences()?;
        Ok(BootstrapPayload {
            workspaces,
            preferences,
            migrated_from_legacy: self.migrated_from_legacy,
        })
    }

    // ─── Workspaces ────────────────────────────────────────────────────────────

    pub fn list_workspaces(&self) -> AppResult<Vec<Workspace>> {
        let conn = self.lock_conn()?;
        let mut stmt = conn.prepare(
            "SELECT id, name, icon, position, created_at FROM servers ORDER BY position ASC, id ASC",
        )?;
        let rows = stmt
            .query_map([], map_workspace_row)?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    pub fn create_workspace(&self, name: &str) -> AppResult<Workspace> {
        let trimmed = validate_name(name, "Workspace name", 80)?;
        let conn = self.lock_conn()?;
        let next_pos: i64 = conn.query_row(
            "SELECT COALESCE(MAX(position), 0) + 1 FROM servers",
            [],
            |r| r.get(0),
        )?;
        let now = Utc::now().to_rfc3339();
        conn.execute(
            "INSERT INTO servers (name, icon, position, created_at) VALUES (?1, NULL, ?2, ?3)",
            params![trimmed, next_pos, now],
        )?;
        let id = conn.last_insert_rowid();
        let ws = conn.query_row(
            "SELECT id, name, icon, position, created_at FROM servers WHERE id = ?1",
            params![id],
            map_workspace_row,
        )?;
        Ok(ws)
    }

    /// Updates workspace name and optionally sets or clears its managed icon.
    /// `icon_update`: `None` keeps current icon, `Some(None)` clears icon, `Some(Some(stored_name))` sets new icon.
    pub fn update_workspace(
        &self,
        id: i64,
        name: &str,
        icon_update: Option<Option<&str>>,
    ) -> AppResult<Workspace> {
        let trimmed = validate_name(name, "Workspace name", 80)?;
        let old_icon: Option<String>;
        let updated: Workspace;
        let orphan_candidates: Vec<String>;

        {
            let mut conn = self.lock_conn()?;
            let tx = conn.transaction()?;

            old_icon = tx
                .query_row("SELECT icon FROM servers WHERE id = ?1", params![id], |r| {
                    r.get(0)
                })
                .optional()?
                .ok_or_else(|| AppError::NotFound(format!("Workspace {} not found", id)))?;

            match icon_update {
                Some(new_icon) => {
                    tx.execute(
                        "UPDATE servers SET name = ?1, icon = ?2 WHERE id = ?3",
                        params![trimmed, new_icon, id],
                    )?;
                }
                None => {
                    tx.execute(
                        "UPDATE servers SET name = ?1 WHERE id = ?2",
                        params![trimmed, id],
                    )?;
                }
            }

            updated = tx.query_row(
                "SELECT id, name, icon, position, created_at FROM servers WHERE id = ?1",
                params![id],
                map_workspace_row,
            )?;

            let mut candidates = Vec::new();
            if let Some(prev) = old_icon {
                if updated.icon_attachment_id.as_deref() != Some(prev.as_str()) {
                    candidates.push(prev);
                }
            }
            orphan_candidates = find_unreferenced_media(&tx, &candidates)?;
            tx.commit()?;
        }

        if !orphan_candidates.is_empty() {
            self.media.remove_files(&orphan_candidates);
        }

        Ok(updated)
    }

    pub fn set_workspace_icon_from_file(&self, id: i64, source_path: &Path) -> AppResult<Workspace> {
        const MAX_ICON_BYTES: u64 = 10 * 1024 * 1024;
        let meta = std::fs::metadata(source_path).map_err(|e| {
            AppError::Media(format!(
                "Cannot read icon file '{}': {}",
                source_path.display(),
                e
            ))
        })?;
        if !meta.is_file() || meta.len() > MAX_ICON_BYTES {
            return Err(AppError::Validation(
                "Workspace icon must be an image file under 10 MB".to_string(),
            ));
        }
        let mime = mime_guess::from_path(source_path)
            .first_or_octet_stream()
            .essence_str()
            .to_string();
        if !matches!(
            mime.as_str(),
            "image/png" | "image/jpeg" | "image/gif" | "image/webp"
        ) {
            return Err(AppError::Validation(
                "Workspace icon must be PNG, JPEG, GIF, or WebP".to_string(),
            ));
        }

        let current = {
            let conn = self.lock_conn()?;
            conn.query_row(
                "SELECT id, name, icon, position, created_at FROM servers WHERE id = ?1",
                params![id],
                map_workspace_row,
            )
            .optional()?
            .ok_or_else(|| AppError::NotFound(format!("Workspace {} not found", id)))?
        };

        let stored = self.media.ingest_file(source_path)?;
        self.update_workspace(id, &current.name, Some(Some(&stored.stored_name)))
    }

    pub fn set_workspace_icon_from_bytes(
        &self,
        id: i64,
        bytes: &[u8],
        original_name: &str,
        mime_hint: Option<&str>,
    ) -> AppResult<Workspace> {
        const MAX_ICON_BYTES: usize = 10 * 1024 * 1024;
        if bytes.is_empty() || bytes.len() > MAX_ICON_BYTES {
            return Err(AppError::Validation(
                "Workspace icon must be an image file under 10 MB".to_string(),
            ));
        }

        let detected_mime = mime_hint
            .filter(|s| !s.trim().is_empty())
            .map(ToOwned::to_owned)
            .unwrap_or_else(|| {
                mime_guess::from_path(original_name)
                    .first_or_octet_stream()
                    .essence_str()
                    .to_string()
            });
        if !matches!(
            detected_mime.as_str(),
            "image/png" | "image/jpeg" | "image/gif" | "image/webp"
        ) {
            return Err(AppError::Validation(
                "Workspace icon must be PNG, JPEG, GIF, or WebP".to_string(),
            ));
        }

        let current = {
            let conn = self.lock_conn()?;
            conn.query_row(
                "SELECT id, name, icon, position, created_at FROM servers WHERE id = ?1",
                params![id],
                map_workspace_row,
            )
            .optional()?
            .ok_or_else(|| AppError::NotFound(format!("Workspace {} not found", id)))?
        };

        let stored = self
            .media
            .ingest_bytes(bytes, original_name, Some(&detected_mime))?;
        self.update_workspace(id, &current.name, Some(Some(&stored.stored_name)))
    }

    pub fn delete_workspace(&self, id: i64) -> AppResult<usize> {
        let orphan_candidates: Vec<String>;
        {
            let mut conn = self.lock_conn()?;
            let tx = conn.transaction()?;

            let exists: Option<Option<String>> = tx
                .query_row("SELECT icon FROM servers WHERE id = ?1", params![id], |r| {
                    r.get(0)
                })
                .optional()?;
            let Some(icon_opt) = exists else {
                return Err(AppError::NotFound(format!("Workspace {} not found", id)));
            };

            let mut candidates = Vec::new();
            if let Some(icon) = icon_opt {
                candidates.push(icon);
            }
            {
                let mut stmt = tx.prepare(
                    "SELECT a.stored_name FROM attachments a
                     INNER JOIN notes n ON n.id = a.note_id
                     INNER JOIN channels c ON c.id = n.channel_id
                     WHERE c.server_id = ?1",
                )?;
                let rows = stmt
                    .query_map(params![id], |r| r.get::<_, String>(0))?
                    .collect::<Result<Vec<_>, _>>()?;
                candidates.extend(rows);
            }

            tx.execute("DELETE FROM servers WHERE id = ?1", params![id])?;
            orphan_candidates = find_unreferenced_media(&tx, &candidates)?;
            tx.commit()?;
        }

        let removed = self.media.remove_files(&orphan_candidates);
        Ok(removed)
    }

    // ─── Channels ──────────────────────────────────────────────────────────────

    pub fn list_channels(&self, workspace_id: i64) -> AppResult<Vec<Channel>> {
        let conn = self.lock_conn()?;
        let mut stmt = conn.prepare(
            "SELECT c.id, c.server_id, c.name, c.type, c.position, c.created_at,
                    (SELECT COUNT(*) FROM notes n WHERE n.channel_id = c.id) AS note_count
             FROM channels c
             WHERE c.server_id = ?1
             ORDER BY c.position ASC, c.id ASC",
        )?;
        let rows = stmt
            .query_map(params![workspace_id], map_channel_row)?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    pub fn list_all_channels(&self) -> AppResult<Vec<Channel>> {
        let conn = self.lock_conn()?;
        let mut stmt = conn.prepare(
            "SELECT c.id, c.server_id, c.name, c.type, c.position, c.created_at,
                    (SELECT COUNT(*) FROM notes n WHERE n.channel_id = c.id) AS note_count
             FROM channels c
             ORDER BY c.server_id ASC, c.position ASC, c.id ASC",
        )?;
        let rows = stmt
            .query_map([], map_channel_row)?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    pub fn create_channel(&self, workspace_id: i64, name: &str) -> AppResult<Channel> {
        let formatted = format_channel_name(name)?;
        let conn = self.lock_conn()?;

        let ws_exists: i64 = conn.query_row(
            "SELECT COUNT(*) FROM servers WHERE id = ?1",
            params![workspace_id],
            |r| r.get(0),
        )?;
        if ws_exists == 0 {
            return Err(AppError::NotFound(format!(
                "Workspace {} not found",
                workspace_id
            )));
        }

        let next_pos: i64 = conn.query_row(
            "SELECT COALESCE(MAX(position), 0) + 1 FROM channels WHERE server_id = ?1",
            params![workspace_id],
            |r| r.get(0),
        )?;
        let now = Utc::now().to_rfc3339();
        conn.execute(
            "INSERT INTO channels (server_id, name, type, position, created_at) VALUES (?1, ?2, 'text', ?3, ?4)",
            params![workspace_id, formatted, next_pos, now],
        )?;
        let id = conn.last_insert_rowid();
        Ok(Channel {
            id,
            workspace_id,
            name: formatted,
            channel_type: "text".to_string(),
            position: next_pos,
            created_at: now,
            note_count: 0,
        })
    }

    pub fn update_channel(&self, id: i64, name: &str) -> AppResult<Channel> {
        let formatted = format_channel_name(name)?;
        let conn = self.lock_conn()?;
        let affected = conn.execute(
            "UPDATE channels SET name = ?1 WHERE id = ?2",
            params![formatted, id],
        )?;
        if affected == 0 {
            return Err(AppError::NotFound(format!("Channel {} not found", id)));
        }
        let ch = conn.query_row(
            "SELECT c.id, c.server_id, c.name, c.type, c.position, c.created_at,
                    (SELECT COUNT(*) FROM notes n WHERE n.channel_id = c.id) AS note_count
             FROM channels c WHERE c.id = ?1",
            params![id],
            map_channel_row,
        )?;
        Ok(ch)
    }

    pub fn delete_channel(&self, id: i64) -> AppResult<usize> {
        let orphan_candidates: Vec<String>;
        {
            let mut conn = self.lock_conn()?;
            let tx = conn.transaction()?;

            let exists: i64 = tx.query_row(
                "SELECT COUNT(*) FROM channels WHERE id = ?1",
                params![id],
                |r| r.get(0),
            )?;
            if exists == 0 {
                return Err(AppError::NotFound(format!("Channel {} not found", id)));
            }

            let candidates = {
                let mut stmt = tx.prepare(
                    "SELECT a.stored_name FROM attachments a
                     INNER JOIN notes n ON n.id = a.note_id
                     WHERE n.channel_id = ?1",
                )?;
                let rows = stmt
                    .query_map(params![id], |r| r.get::<_, String>(0))?
                    .collect::<Result<Vec<_>, _>>()?;
                rows
            };

            tx.execute("DELETE FROM channels WHERE id = ?1", params![id])?;
            orphan_candidates = find_unreferenced_media(&tx, &candidates)?;
            tx.commit()?;
        }

        let removed = self.media.remove_files(&orphan_candidates);
        Ok(removed)
    }

    // ─── Attachments & Notes ───────────────────────────────────────────────────

    /// Ingests a file or byte payload into `MediaVault` and inserts an unstaged attachment row
    /// (`note_id = NULL`) so the composer can preview it as a removable chip before sending.
    pub fn stage_attachment_from_stored(&self, stored: StoredMedia) -> AppResult<Attachment> {
        let conn = self.lock_conn()?;
        let id = uuid::Uuid::new_v4().to_string();
        let now = Utc::now().to_rfc3339();
        conn.execute(
            "INSERT INTO attachments (id, note_id, original_name, stored_name, mime_type, size_bytes, sha256, created_at)
             VALUES (?1, NULL, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![
                id,
                stored.original_name,
                stored.stored_name,
                stored.mime_type,
                stored.size_bytes,
                stored.sha256,
                now
            ],
        )?;
        Ok(Attachment {
            id,
            note_id: None,
            original_name: stored.original_name,
            media_url: MediaVault::media_url_for(&stored.stored_name),
            stored_name: stored.stored_name,
            mime_type: stored.mime_type,
            size_bytes: stored.size_bytes,
            created_at: now,
        })
    }

    pub fn stage_attachment_from_file(&self, path: &Path) -> AppResult<Attachment> {
        let stored = self.media.ingest_file(path)?;
        self.stage_attachment_from_stored(stored)
    }

    pub fn stage_attachment_from_bytes(
        &self,
        bytes: &[u8],
        original_name: &str,
        mime_hint: Option<&str>,
    ) -> AppResult<Attachment> {
        let stored = self.media.ingest_bytes(bytes, original_name, mime_hint)?;
        self.stage_attachment_from_stored(stored)
    }

    /// Removes a staged (or attached) attachment and cleans up the underlying file if unreferenced.
    pub fn discard_attachment(&self, attachment_id: &str) -> AppResult<()> {
        let orphan_candidates: Vec<String>;
        {
            let mut conn = self.lock_conn()?;
            let tx = conn.transaction()?;
            let stored: Option<String> = tx
                .query_row(
                    "SELECT stored_name FROM attachments WHERE id = ?1",
                    params![attachment_id],
                    |r| r.get(0),
                )
                .optional()?;
            let Some(stored_name) = stored else {
                return Ok(());
            };
            tx.execute(
                "DELETE FROM attachments WHERE id = ?1",
                params![attachment_id],
            )?;
            orphan_candidates = find_unreferenced_media(&tx, &[stored_name])?;
            tx.commit()?;
        }
        if !orphan_candidates.is_empty() {
            self.media.remove_files(&orphan_candidates);
        }
        Ok(())
    }

    pub fn list_notes(&self, channel_id: i64) -> AppResult<Vec<Note>> {
        let conn = self.lock_conn()?;
        let mut stmt = conn.prepare(
            "SELECT id, channel_id, content, timestamp, updated_at, is_edited, is_pinned
             FROM notes
             WHERE channel_id = ?1
             ORDER BY timestamp ASC, id ASC",
        )?;

        let mut notes: Vec<Note> = stmt
            .query_map(params![channel_id], |row| {
                Ok(Note {
                    id: row.get(0)?,
                    channel_id: row.get(1)?,
                    content: row.get(2)?,
                    timestamp: row.get(3)?,
                    updated_at: row.get(4)?,
                    is_edited: row.get::<_, i64>(5)? != 0,
                    is_pinned: row.get::<_, i64>(6)? != 0,
                    attachments: Vec::new(),
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;

        if notes.is_empty() {
            return Ok(notes);
        }

        let mut att_stmt = conn.prepare(
            "SELECT a.id, a.note_id, a.original_name, a.stored_name, a.mime_type, a.size_bytes, a.created_at
             FROM attachments a
             INNER JOIN notes n ON n.id = a.note_id
             WHERE n.channel_id = ?1
             ORDER BY a.created_at ASC, a.id ASC",
        )?;

        let mut att_map: HashMap<i64, Vec<Attachment>> = HashMap::new();
        let att_rows = att_stmt.query_map(params![channel_id], map_attachment_row)?;
        for att in att_rows {
            let att = att?;
            if let Some(nid) = att.note_id {
                att_map.entry(nid).or_default().push(att);
            }
        }

        for note in &mut notes {
            if let Some(list) = att_map.remove(&note.id) {
                note.attachments = list;
            }
        }

        Ok(notes)
    }

    pub fn create_note(
        &self,
        channel_id: i64,
        content: &str,
        attachment_ids: &[String],
    ) -> AppResult<Note> {
        let trimmed_check = content.trim();
        if trimmed_check.is_empty() && attachment_ids.is_empty() {
            return Err(AppError::Validation(
                "Note must contain text or at least one attachment".to_string(),
            ));
        }

        let mut conn = self.lock_conn()?;
        let tx = conn.transaction()?;

        let ch_exists: i64 = tx.query_row(
            "SELECT COUNT(*) FROM channels WHERE id = ?1",
            params![channel_id],
            |r| r.get(0),
        )?;
        if ch_exists == 0 {
            return Err(AppError::NotFound(format!(
                "Channel {} not found",
                channel_id
            )));
        }

        let now = Utc::now().to_rfc3339();
        let clean_content = content.trim_end().to_string();
        tx.execute(
            "INSERT INTO notes (channel_id, content, timestamp, is_edited, is_pinned)
             VALUES (?1, ?2, ?3, 0, 0)",
            params![channel_id, clean_content, now],
        )?;
        let note_id = tx.last_insert_rowid();

        for att_id in attachment_ids {
            tx.execute(
                "UPDATE attachments SET note_id = ?1 WHERE id = ?2 AND note_id IS NULL",
                params![note_id, att_id],
            )?;
        }

        let attachments = {
            let mut stmt = tx.prepare(
                "SELECT id, note_id, original_name, stored_name, mime_type, size_bytes, created_at
                 FROM attachments WHERE note_id = ?1 ORDER BY created_at ASC, id ASC",
            )?;
            let rows = stmt
                .query_map(params![note_id], map_attachment_row)?
                .collect::<Result<Vec<_>, _>>()?;
            rows
        };

        tx.commit()?;

        Ok(Note {
            id: note_id,
            channel_id,
            content: clean_content,
            timestamp: now,
            updated_at: None,
            is_edited: false,
            is_pinned: false,
            attachments,
        })
    }

    pub fn update_note(&self, id: i64, content: &str) -> AppResult<Note> {
        let clean = content.trim_end().to_string();
        let conn = self.lock_conn()?;

        let att_count: i64 = conn.query_row(
            "SELECT COUNT(*) FROM attachments WHERE note_id = ?1",
            params![id],
            |r| r.get(0),
        )?;
        if clean.trim().is_empty() && att_count == 0 {
            return Err(AppError::Validation(
                "Note cannot be empty without attachments".to_string(),
            ));
        }

        let now = Utc::now().to_rfc3339();
        let affected = conn.execute(
            "UPDATE notes SET content = ?1, is_edited = 1, updated_at = ?2 WHERE id = ?3",
            params![clean, now, id],
        )?;
        if affected == 0 {
            return Err(AppError::NotFound(format!("Note {} not found", id)));
        }

        load_single_note(&conn, id)
    }

    pub fn toggle_pin_note(&self, id: i64, pinned: bool) -> AppResult<Note> {
        let conn = self.lock_conn()?;
        let affected = conn.execute(
            "UPDATE notes SET is_pinned = ?1 WHERE id = ?2",
            params![if pinned { 1 } else { 0 }, id],
        )?;
        if affected == 0 {
            return Err(AppError::NotFound(format!("Note {} not found", id)));
        }
        load_single_note(&conn, id)
    }

    pub fn delete_note(&self, id: i64) -> AppResult<usize> {
        let orphan_candidates: Vec<String>;
        {
            let mut conn = self.lock_conn()?;
            let tx = conn.transaction()?;

            let exists: i64 = tx.query_row(
                "SELECT COUNT(*) FROM notes WHERE id = ?1",
                params![id],
                |r| r.get(0),
            )?;
            if exists == 0 {
                return Err(AppError::NotFound(format!("Note {} not found", id)));
            }

            let candidates = {
                let mut stmt = tx.prepare(
                    "SELECT stored_name FROM attachments WHERE note_id = ?1",
                )?;
                let rows = stmt
                    .query_map(params![id], |r| r.get::<_, String>(0))?
                    .collect::<Result<Vec<_>, _>>()?;
                rows
            };

            tx.execute("DELETE FROM notes WHERE id = ?1", params![id])?;
            orphan_candidates = find_unreferenced_media(&tx, &candidates)?;
            tx.commit()?;
        }

        let removed = self.media.remove_files(&orphan_candidates);
        Ok(removed)
    }

    // ─── Search (FTS5 + safe fallback) ─────────────────────────────────────────

    pub fn search_notes(
        &self,
        query: &str,
        channel_id: Option<i64>,
        limit: usize,
    ) -> AppResult<Vec<SearchResult>> {
        let trimmed = query.trim();
        if trimmed.is_empty() {
            return Ok(Vec::new());
        }

        let cap = limit.clamp(1, 200) as i64;
        let conn = self.lock_conn()?;

        if let Some(fts_query) = build_safe_fts_query(trimmed) {
            let fts_attempt = run_fts_search(&conn, &fts_query, channel_id, cap);
            if let Ok(results) = fts_attempt {
                if !results.is_empty() {
                    return Ok(results);
                }
            }
        }

        // Fallback LIKE search (handles punctuation-heavy strings like "C++", URLs, filenames)
        let like_pattern = format!("%{}%", escape_like(trimmed));
        let sql = if channel_id.is_some() {
            "SELECT n.id, n.channel_id, c.name, c.server_id, s.name, n.content, n.timestamp, n.is_pinned
             FROM notes n
             INNER JOIN channels c ON c.id = n.channel_id
             INNER JOIN servers s ON s.id = c.server_id
             WHERE n.channel_id = ?2 AND n.content LIKE ?1 ESCAPE '\\'
             ORDER BY n.timestamp DESC, n.id DESC
             LIMIT ?3"
        } else {
            "SELECT n.id, n.channel_id, c.name, c.server_id, s.name, n.content, n.timestamp, n.is_pinned
             FROM notes n
             INNER JOIN channels c ON c.id = n.channel_id
             INNER JOIN servers s ON s.id = c.server_id
             WHERE n.content LIKE ?1 ESCAPE '\\'
             ORDER BY n.timestamp DESC, n.id DESC
             LIMIT ?2"
        };

        let mut stmt = conn.prepare(sql)?;
        let rows = if let Some(cid) = channel_id {
            stmt.query_map(params![like_pattern, cid, cap], map_search_row)?
                .collect::<Result<Vec<_>, _>>()?
        } else {
            stmt.query_map(params![like_pattern, cap], map_search_row)?
                .collect::<Result<Vec<_>, _>>()?
        };
        Ok(rows)
    }

    // ─── Preferences ───────────────────────────────────────────────────────────

    pub fn get_preferences(&self) -> AppResult<Preferences> {
        let conn = self.lock_conn()?;
        let mut stmt = conn.prepare("SELECT key, value FROM preferences")?;
        let mut map: HashMap<String, String> = HashMap::new();
        for row in stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))? {
            let (k, v) = row?;
            map.insert(k, v);
        }

        let mut prefs = Preferences::default();
        if let Some(v) = map.get("theme") {
            if matches!(v.as_str(), "dark" | "black" | "light") {
                prefs.theme = v.clone();
            }
        }
        if let Some(v) = map.get("fontSize") {
            prefs.font_size = v.clone();
        }
        if let Some(v) = map.get("accentColor") {
            prefs.accent_color = v.clone();
        }
        if let Some(v) = map.get("userStatus") {
            prefs.user_status = v.clone();
        }
        if let Some(v) = map.get("minimizeToTray") {
            prefs.minimize_to_tray = v == "true";
        }
        if let Some(v) = map.get("lastWorkspaceId") {
            prefs.last_workspace_id = v.parse::<i64>().ok();
        }
        if let Some(v) = map.get("lastChannelId") {
            prefs.last_channel_id = v.parse::<i64>().ok();
        }
        Ok(prefs)
    }

    pub fn update_preferences(&self, patch: &serde_json::Map<String, serde_json::Value>) -> AppResult<Preferences> {
        {
            let mut conn = self.lock_conn()?;
            let tx = conn.transaction()?;

            for (key, val) in patch {
                if val.is_null() {
                    if matches!(key.as_str(), "lastWorkspaceId" | "lastChannelId") {
                        tx.execute("DELETE FROM preferences WHERE key = ?1", params![key])?;
                    }
                    continue;
                }

                let serialized = match (key.as_str(), val) {
                    ("theme", serde_json::Value::String(s))
                        if matches!(s.as_str(), "dark" | "black" | "light") =>
                    {
                        s.clone()
                    }
                    ("fontSize", serde_json::Value::String(s))
                        if matches!(s.as_str(), "13px" | "15px" | "17px" | "19px") =>
                    {
                        s.clone()
                    }
                    ("accentColor", serde_json::Value::String(s)) if is_valid_hex_color(s) => {
                        s.clone()
                    }
                    ("userStatus", serde_json::Value::String(s))
                        if matches!(s.as_str(), "Online" | "Idle" | "Do Not Disturb") =>
                    {
                        s.clone()
                    }
                    ("minimizeToTray", serde_json::Value::Bool(b)) => b.to_string(),
                    ("lastWorkspaceId" | "lastChannelId", serde_json::Value::Number(n))
                        if n.as_i64().is_some() =>
                    {
                        n.to_string()
                    }
                    ("theme" | "fontSize" | "accentColor" | "userStatus" | "minimizeToTray"
                    | "lastWorkspaceId" | "lastChannelId", _) => {
                        return Err(AppError::Validation(format!(
                            "Invalid preference value for '{}'",
                            key
                        )));
                    }
                    _ => continue,
                };

                tx.execute(
                    "INSERT INTO preferences (key, value) VALUES (?1, ?2)
                     ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                    params![key, serialized],
                )?;
            }
            tx.commit()?;
        }
        self.get_preferences()
    }

    // ─── Markdown Export ───────────────────────────────────────────────────────

    pub fn export_channel_markdown(
        &self,
        channel_id: i64,
        dest_file: &Path,
    ) -> AppResult<ExportResult> {
        let (workspace_name, channel) = {
            let conn = self.lock_conn()?;
            conn.query_row(
                "SELECT s.name, c.id, c.server_id, c.name, c.type, c.position, c.created_at,
                        (SELECT COUNT(*) FROM notes n WHERE n.channel_id = c.id) AS note_count
                 FROM channels c
                 INNER JOIN servers s ON s.id = c.server_id
                 WHERE c.id = ?1",
                params![channel_id],
                |row| {
                    let ws_name: String = row.get(0)?;
                    let ch = Channel {
                        id: row.get(1)?,
                        workspace_id: row.get(2)?,
                        name: row.get(3)?,
                        channel_type: row.get(4)?,
                        position: row.get(5)?,
                        created_at: row.get(6)?,
                        note_count: row.get(7)?,
                    };
                    Ok((ws_name, ch))
                },
            )
            .optional()?
            .ok_or_else(|| AppError::NotFound(format!("Channel {} not found", channel_id)))?
        };

        let notes = self.list_notes(channel_id)?;
        export::write_channel_markdown(&workspace_name, &channel, &notes, &self.media, dest_file)
    }

    pub fn export_workspace_markdown(
        &self,
        workspace_id: i64,
        dest_dir: &Path,
    ) -> AppResult<ExportResult> {
        let workspace = {
            let conn = self.lock_conn()?;
            conn.query_row(
                "SELECT id, name, icon, position, created_at FROM servers WHERE id = ?1",
                params![workspace_id],
                map_workspace_row,
            )
            .optional()?
            .ok_or_else(|| AppError::NotFound(format!("Workspace {} not found", workspace_id)))?
        };

        let channels = self.list_channels(workspace_id)?;
        let mut pairs = Vec::with_capacity(channels.len());
        for ch in channels {
            let notes = self.list_notes(ch.id)?;
            pairs.push((ch, notes));
        }
        export::write_workspace_markdown(&workspace, &pairs, &self.media, dest_dir)
    }
}

// ─── Helpers ───────────────────────────────────────────────────────────────────

fn validate_name(raw: &str, field: &str, max_len: usize) -> AppResult<String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err(AppError::Validation(format!("{} cannot be empty", field)));
    }
    if trimmed.chars().count() > max_len {
        return Err(AppError::Validation(format!(
            "{} must be at most {} characters",
            field, max_len
        )));
    }
    Ok(trimmed.to_string())
}

pub fn format_channel_name(raw: &str) -> AppResult<String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err(AppError::Validation(
            "Channel name cannot be empty".to_string(),
        ));
    }
    let formatted: String = trimmed
        .to_lowercase()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join("-");
    if formatted.chars().count() > 64 {
        return Err(AppError::Validation(
            "Channel name must be at most 64 characters".to_string(),
        ));
    }
    Ok(formatted)
}

fn map_workspace_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<Workspace> {
    let icon: Option<String> = row.get(2)?;
    let icon_url = icon
        .as_deref()
        .filter(|s| !s.is_empty())
        .map(MediaVault::media_url_for);
    Ok(Workspace {
        id: row.get(0)?,
        name: row.get(1)?,
        icon_attachment_id: icon,
        icon_url,
        position: row.get(3)?,
        created_at: row.get(4)?,
    })
}

fn map_channel_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<Channel> {
    Ok(Channel {
        id: row.get(0)?,
        workspace_id: row.get(1)?,
        name: row.get(2)?,
        channel_type: row.get(3)?,
        position: row.get(4)?,
        created_at: row.get(5)?,
        note_count: row.get(6)?,
    })
}

fn map_attachment_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<Attachment> {
    let stored_name: String = row.get(3)?;
    Ok(Attachment {
        id: row.get(0)?,
        note_id: row.get(1)?,
        original_name: row.get(2)?,
        media_url: MediaVault::media_url_for(&stored_name),
        stored_name,
        mime_type: row.get(4)?,
        size_bytes: row.get(5)?,
        created_at: row.get(6)?,
    })
}

fn map_search_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<SearchResult> {
    Ok(SearchResult {
        note_id: row.get(0)?,
        channel_id: row.get(1)?,
        channel_name: row.get(2)?,
        workspace_id: row.get(3)?,
        workspace_name: row.get(4)?,
        content: row.get(5)?,
        timestamp: row.get(6)?,
        is_pinned: row.get::<_, i64>(7)? != 0,
    })
}

fn load_single_note(conn: &Connection, id: i64) -> AppResult<Note> {
    let mut note = conn
        .query_row(
            "SELECT id, channel_id, content, timestamp, updated_at, is_edited, is_pinned
             FROM notes WHERE id = ?1",
            params![id],
            |row| {
                Ok(Note {
                    id: row.get(0)?,
                    channel_id: row.get(1)?,
                    content: row.get(2)?,
                    timestamp: row.get(3)?,
                    updated_at: row.get(4)?,
                    is_edited: row.get::<_, i64>(5)? != 0,
                    is_pinned: row.get::<_, i64>(6)? != 0,
                    attachments: Vec::new(),
                })
            },
        )
        .optional()?
        .ok_or_else(|| AppError::NotFound(format!("Note {} not found", id)))?;

    let mut stmt = conn.prepare(
        "SELECT id, note_id, original_name, stored_name, mime_type, size_bytes, created_at
         FROM attachments WHERE note_id = ?1 ORDER BY created_at ASC, id ASC",
    )?;
    note.attachments = stmt
        .query_map(params![id], map_attachment_row)?
        .collect::<Result<Vec<_>, _>>()?;

    Ok(note)
}

fn find_unreferenced_media(conn: &Connection, candidates: &[String]) -> AppResult<Vec<String>> {
    let unique: HashSet<&str> = candidates.iter().map(String::as_str).collect();
    let mut orphans = Vec::new();
    for stored_name in unique {
        let att_refs: i64 = conn.query_row(
            "SELECT COUNT(*) FROM attachments WHERE stored_name = ?1",
            params![stored_name],
            |r| r.get(0),
        )?;
        let icon_refs: i64 = conn.query_row(
            "SELECT COUNT(*) FROM servers WHERE icon = ?1",
            params![stored_name],
            |r| r.get(0),
        )?;
        if att_refs == 0 && icon_refs == 0 {
            orphans.push(stored_name.to_string());
        }
    }
    Ok(orphans)
}

fn is_valid_hex_color(raw: &str) -> bool {
    let bytes = raw.as_bytes();
    bytes.len() == 7 && bytes[0] == b'#' && bytes[1..].iter().all(|b| b.is_ascii_hexdigit())
}

fn build_safe_fts_query(raw: &str) -> Option<String> {
    // Queries with non-alphanumeric symbols like "C++", "c#", or URLs are more accurately matched via LIKE
    if raw
        .chars()
        .any(|c| !c.is_alphanumeric() && !c.is_whitespace() && c != '_' && c != '-')
    {
        return None;
    }
    let tokens: Vec<String> = raw
        .split(|c: char| c.is_whitespace() || c == '-')
        .filter(|word| !word.is_empty())
        .map(|word| format!("\"{}\"*", word))
        .collect();
    if tokens.is_empty() {
        None
    } else {
        Some(tokens.join(" AND "))
    }
}

fn run_fts_search(
    conn: &Connection,
    fts_query: &str,
    channel_id: Option<i64>,
    limit: i64,
) -> AppResult<Vec<SearchResult>> {
    let sql = if channel_id.is_some() {
        "SELECT n.id, n.channel_id, c.name, c.server_id, s.name, n.content, n.timestamp, n.is_pinned
         FROM notes_fts f
         INNER JOIN notes n ON n.id = f.rowid
         INNER JOIN channels c ON c.id = n.channel_id
         INNER JOIN servers s ON s.id = c.server_id
         WHERE notes_fts MATCH ?1 AND n.channel_id = ?2
         ORDER BY bm25(notes_fts), n.timestamp DESC
         LIMIT ?3"
    } else {
        "SELECT n.id, n.channel_id, c.name, c.server_id, s.name, n.content, n.timestamp, n.is_pinned
         FROM notes_fts f
         INNER JOIN notes n ON n.id = f.rowid
         INNER JOIN channels c ON c.id = n.channel_id
         INNER JOIN servers s ON s.id = c.server_id
         WHERE notes_fts MATCH ?1
         ORDER BY bm25(notes_fts), n.timestamp DESC
         LIMIT ?2"
    };

    let mut stmt = conn.prepare(sql)?;
    let rows = if let Some(cid) = channel_id {
        stmt.query_map(params![fts_query, cid, limit], map_search_row)?
            .collect::<Result<Vec<_>, _>>()?
    } else {
        stmt.query_map(params![fts_query, limit], map_search_row)?
            .collect::<Result<Vec<_>, _>>()?
    };
    Ok(rows)
}

fn escape_like(input: &str) -> String {
    input
        .replace('\\', "\\\\")
        .replace('%', "\\%")
        .replace('_', "\\_")
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::TempDir;

    fn create_legacy_v1_fixture(dir: &Path) -> (std::path::PathBuf, std::path::PathBuf) {
        let legacy_dir = dir.join("legacy_electron");
        fs::create_dir_all(&legacy_dir).unwrap();
        let legacy_db = legacy_dir.join("noteroihan.db");
        let pasted_img = legacy_dir.join("pasted_image_1786732910423.png");
        fs::write(&pasted_img, b"\x89PNG\r\n\x1a\nfake-png-data").unwrap();

        let conn = Connection::open(&legacy_db).unwrap();
        conn.execute_batch(
            "
            CREATE TABLE servers (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                icon TEXT
            );
            CREATE TABLE channels (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                server_id INTEGER,
                name TEXT NOT NULL,
                type TEXT DEFAULT 'text',
                FOREIGN KEY(server_id) REFERENCES servers(id)
            );
            CREATE TABLE notes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                channel_id INTEGER,
                content TEXT,
                media_path TEXT,
                timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
                is_edited BOOLEAN DEFAULT 0,
                FOREIGN KEY(channel_id) REFERENCES channels(id)
            );
            INSERT INTO servers (id, name, icon) VALUES (1, 'Home', NULL), (2, 'Work', NULL);
            INSERT INTO channels (id, server_id, name, type) VALUES (1, 1, 'general', 'text'), (2, 2, 'ideas', 'text');
            ",
        )
        .unwrap();

        let pasted_url = format!(
            "Architecture note file:///{}",
            pasted_img.to_string_lossy().replace('\\', "/")
        );
        conn.execute(
            "INSERT INTO notes (id, channel_id, content, timestamp, is_edited) VALUES (1, 1, ?1, '2026-08-15 09:57:09', 1)",
            params![pasted_url],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO notes (id, channel_id, content, timestamp, is_edited) VALUES (2, 2, 'Missing file:///Z:/does/not/exist.png still kept', '2026-08-16 10:00:00', 0)",
            [],
        )
        .unwrap();

        (legacy_db, pasted_img)
    }

    #[test]
    fn seeds_default_workspace_and_channel_on_fresh_install() {
        let dir = TempDir::new().unwrap();
        let store = VaultStore::open(
            &dir.path().join("vault.db"),
            &dir.path().join("media"),
            None,
        )
        .unwrap();

        assert!(!store.migrated_from_legacy());
        let workspaces = store.list_workspaces().unwrap();
        assert_eq!(workspaces.len(), 1);
        assert_eq!(workspaces[0].name, "Home");

        let channels = store.list_channels(workspaces[0].id).unwrap();
        assert_eq!(channels.len(), 1);
        assert_eq!(channels[0].name, "general");
    }

    #[test]
    fn imports_legacy_electron_db_safely_and_normalizes_attachments_idempotently() {
        let dir = TempDir::new().unwrap();
        let (legacy_db, legacy_png) = create_legacy_v1_fixture(dir.path());
        let target_db = dir.path().join("tauri_data").join("noteroihan.db");
        let media_dir = dir.path().join("tauri_data").join("media");

        let store = VaultStore::open(&target_db, &media_dir, Some(&legacy_db)).unwrap();
        assert!(store.migrated_from_legacy());
        // Original legacy DB and PNG remain untouched
        assert!(legacy_db.exists());
        assert!(legacy_png.exists());
        // Backup snapshot was created beside target DB
        let backups: Vec<_> = fs::read_dir(target_db.parent().unwrap())
            .unwrap()
            .filter_map(|e| e.ok())
            .filter(|e| e.file_name().to_string_lossy().contains(".pre-v2."))
            .collect();
        assert_eq!(backups.len(), 1);

        let workspaces = store.list_workspaces().unwrap();
        assert_eq!(workspaces.len(), 2);
        assert_eq!(workspaces[0].name, "Home");

        let notes_ch1 = store.list_notes(1).unwrap();
        assert_eq!(notes_ch1.len(), 1);
        assert_eq!(notes_ch1[0].content, "Architecture note");
        assert_eq!(notes_ch1[0].timestamp, "2026-08-15T09:57:09Z");
        assert!(notes_ch1[0].is_edited);
        assert_eq!(notes_ch1[0].attachments.len(), 1);
        assert_eq!(
            notes_ch1[0].attachments[0].original_name,
            "pasted_image_1786732910423.png"
        );
        assert!(store
            .media()
            .resolve_safe_path(&notes_ch1[0].attachments[0].stored_name)
            .is_ok());

        // Missing external path keeps text intact rather than deleting it
        let notes_ch2 = store.list_notes(2).unwrap();
        assert!(notes_ch2[0].content.contains("does/not/exist.png"));
        assert!(notes_ch2[0].attachments.is_empty());

        // Re-opening the migrated DB is completely idempotent
        drop(store);
        let store2 = VaultStore::open(&target_db, &media_dir, Some(&legacy_db)).unwrap();
        assert!(!store2.migrated_from_legacy());
        assert_eq!(store2.list_notes(1).unwrap()[0].attachments.len(), 1);
    }

    #[test]
    fn updates_workspace_name_and_icon_and_garbage_collects_replaced_icons() {
        let dir = TempDir::new().unwrap();
        let store = VaultStore::open(
            &dir.path().join("vault.db"),
            &dir.path().join("media"),
            None,
        )
        .unwrap();

        let ws = store.create_workspace("Design").unwrap();
        let icon1 = dir.path().join("icon1.png");
        let icon2 = dir.path().join("icon2.png");
        fs::write(&icon1, b"png-one").unwrap();
        fs::write(&icon2, b"png-two").unwrap();

        let ws = store.set_workspace_icon_from_file(ws.id, &icon1).unwrap();
        let stored1 = ws.icon_attachment_id.clone().unwrap();
        assert!(store.media().resolve_safe_path(&stored1).is_ok());

        let ws = store.set_workspace_icon_from_file(ws.id, &icon2).unwrap();
        let stored2 = ws.icon_attachment_id.clone().unwrap();
        assert_ne!(stored1, stored2);
        assert!(store.media().resolve_safe_path(&stored1).is_err());
        assert!(store.media().resolve_safe_path(&stored2).is_ok());

        let ws = store
            .update_workspace(ws.id, "Design Studio", Some(None))
            .unwrap();
        assert_eq!(ws.name, "Design Studio");
        assert!(ws.icon_attachment_id.is_none());
        assert!(store.media().resolve_safe_path(&stored2).is_err());
    }

    #[test]
    fn cascades_deletes_and_deduplicates_shared_attachments_on_gc() {
        let dir = TempDir::new().unwrap();
        let store = VaultStore::open(
            &dir.path().join("vault.db"),
            &dir.path().join("media"),
            None,
        )
        .unwrap();

        let ws = store.create_workspace("Projects").unwrap();
        let ch = store.create_channel(ws.id, "Rust Notes").unwrap();
        assert_eq!(ch.name, "rust-notes");

        // Stage the exact same image bytes onto two different notes
        let att1 = store
            .stage_attachment_from_bytes(b"shared-diagram-png", "diag.png", Some("image/png"))
            .unwrap();
        let att2 = store
            .stage_attachment_from_bytes(b"shared-diagram-png", "diag2.png", Some("image/png"))
            .unwrap();
        assert_eq!(att1.stored_name, att2.stored_name);

        let n1 = store.create_note(ch.id, "First note", &[att1.id]).unwrap();
        let n2 = store.create_note(ch.id, "Second note", &[att2.id]).unwrap();

        // Deleting first note keeps the shared file alive for second note
        let removed1 = store.delete_note(n1.id).unwrap();
        assert_eq!(removed1, 0);
        assert!(store.media().resolve_safe_path(&att1.stored_name).is_ok());

        // Deleting workspace cascades channel + second note + finally GC's the file
        let removed2 = store.delete_workspace(ws.id).unwrap();
        assert_eq!(removed2, 1);
        assert!(store.media().resolve_safe_path(&att2.stored_name).is_err());
        assert!(store.list_channels(ws.id).unwrap().is_empty());
        assert!(store.list_notes(ch.id).unwrap().is_empty());
        assert_eq!(n2.channel_id, ch.id);
    }

    #[test]
    fn searches_with_fts5_and_handles_punctuation_queries_safely() {
        let dir = TempDir::new().unwrap();
        let store = VaultStore::open(
            &dir.path().join("vault.db"),
            &dir.path().join("media"),
            None,
        )
        .unwrap();

        let ws = store.list_workspaces().unwrap()[0].clone();
        let ch1 = store.list_channels(ws.id).unwrap()[0].clone();
        let ch2 = store.create_channel(ws.id, "snippets").unwrap();

        let note1 = store
            .create_note(ch1.id, "Learning Rust ownership and SQLite FTS5 indexing", &[])
            .unwrap();
        let _note2 = store
            .create_note(ch2.id, "Compare C++ pointers vs Rust borrow checker", &[])
            .unwrap();

        let global = store.search_notes("Rust", None, 20).unwrap();
        assert_eq!(global.len(), 2);

        let scoped = store.search_notes("Rust", Some(ch1.id), 20).unwrap();
        assert_eq!(scoped.len(), 1);
        assert_eq!(scoped[0].note_id, note1.id);

        // Punctuation query never errors and finds C++ cleanly
        let cpp = store.search_notes("C++", None, 20).unwrap();
        assert_eq!(cpp.len(), 1);
        assert!(cpp[0].content.contains("C++"));

        // Pin & edit propagate to search
        let edited = store
            .update_note(note1.id, "Mastered Rust ownership and Tauri v2")
            .unwrap();
        assert!(edited.is_edited);
        let pinned = store.toggle_pin_note(note1.id, true).unwrap();
        assert!(pinned.is_pinned);

        let after_edit = store.search_notes("Tauri", None, 20).unwrap();
        assert_eq!(after_edit.len(), 1);
        assert!(after_edit[0].is_pinned);
    }

    #[test]
    fn exports_channel_and_workspace_markdown_with_assets() {
        let dir = TempDir::new().unwrap();
        let store = VaultStore::open(
            &dir.path().join("vault.db"),
            &dir.path().join("media"),
            None,
        )
        .unwrap();

        let ws = store.list_workspaces().unwrap()[0].clone();
        let ch = store.list_channels(ws.id).unwrap()[0].clone();
        let att = store
            .stage_attachment_from_bytes(b"img-bytes", "mock.png", Some("image/png"))
            .unwrap();
        store
            .create_note(ch.id, "Hello **Markdown** export", &[att.id])
            .unwrap();

        let md_file = dir.path().join("exports").join("general.md");
        let ch_res = store.export_channel_markdown(ch.id, &md_file).unwrap();
        assert_eq!(ch_res.note_count, 1);
        assert_eq!(ch_res.attachment_count, 1);
        let md_text = fs::read_to_string(&md_file).unwrap();
        assert!(md_text.contains("Hello **Markdown** export"));
        assert!(md_text.contains("![mock.png](general_assets/"));

        let ws_res = store
            .export_workspace_markdown(ws.id, &dir.path().join("ws_export"))
            .unwrap();
        assert_eq!(ws_res.file_count, 1);
        assert_eq!(ws_res.attachment_count, 1);
    }

    #[test]
    fn persists_preferences_in_sqlite() {
        let dir = TempDir::new().unwrap();
        let store = VaultStore::open(
            &dir.path().join("vault.db"),
            &dir.path().join("media"),
            None,
        )
        .unwrap();

        let mut patch = serde_json::Map::new();
        patch.insert("theme".into(), serde_json::json!("black"));
        patch.insert("accentColor".into(), serde_json::json!("#22c55e"));
        patch.insert("minimizeToTray".into(), serde_json::json!(false));
        patch.insert("userStatus".into(), serde_json::json!("Do Not Disturb"));

        let prefs = store.update_preferences(&patch).unwrap();
        assert_eq!(prefs.theme, "black");
        assert_eq!(prefs.accent_color, "#22c55e");
        assert!(!prefs.minimize_to_tray);
        assert_eq!(prefs.user_status, "Do Not Disturb");
    }
}
