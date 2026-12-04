#[cfg(not(any(target_os = "android", target_os = "ios")))]
use std::io::Cursor;
use std::path::PathBuf;
use std::sync::Arc;

#[cfg(not(any(target_os = "android", target_os = "ios")))]
use chrono::Utc;
#[cfg(not(any(target_os = "android", target_os = "ios")))]
use image::{ColorType, ImageEncoder};
use tauri::{AppHandle, State};
use tauri_plugin_opener::OpenerExt;

use crate::error::{AppError, AppResult};
use crate::models::{
    Attachment, BootstrapPayload, Channel, ExportResult, Note, Preferences, SearchResult, Workspace,
};
use crate::vault::VaultStore;

pub type SharedVault = Arc<VaultStore>;

/// Runs a blocking SQLite/filesystem vault operation on Tauri's blocking worker pool.
async fn run_vault<T, F>(vault: State<'_, SharedVault>, f: F) -> AppResult<T>
where
    T: Send + 'static,
    F: FnOnce(&VaultStore) -> AppResult<T> + Send + 'static,
{
    let vault = Arc::clone(&vault);
    tauri::async_runtime::spawn_blocking(move || f(&vault))
        .await
        .map_err(|e| AppError::Internal(e.to_string()))?
}

#[tauri::command]
pub async fn bootstrap(vault: State<'_, SharedVault>) -> AppResult<BootstrapPayload> {
    run_vault(vault, |v| v.bootstrap()).await
}

// ─── Workspaces ────────────────────────────────────────────────────────────────

#[tauri::command]
pub async fn list_workspaces(vault: State<'_, SharedVault>) -> AppResult<Vec<Workspace>> {
    run_vault(vault, |v| v.list_workspaces()).await
}

#[tauri::command]
pub async fn create_workspace(
    vault: State<'_, SharedVault>,
    name: String,
) -> AppResult<Workspace> {
    run_vault(vault, move |v| v.create_workspace(&name)).await
}

#[tauri::command]
pub async fn update_workspace(
    vault: State<'_, SharedVault>,
    id: i64,
    name: String,
    remove_icon: Option<bool>,
) -> AppResult<Workspace> {
    run_vault(vault, move |v| {
        let icon_update = if remove_icon.unwrap_or(false) {
            Some(None)
        } else {
            None
        };
        v.update_workspace(id, &name, icon_update)
    })
    .await
}

#[tauri::command]
pub async fn set_workspace_icon(
    vault: State<'_, SharedVault>,
    id: i64,
    source_path: String,
) -> AppResult<Workspace> {
    run_vault(vault, move |v| {
        v.set_workspace_icon_from_file(id, &PathBuf::from(source_path))
    })
    .await
}

#[tauri::command]
pub async fn set_workspace_icon_bytes(
    vault: State<'_, SharedVault>,
    id: i64,
    bytes: Vec<u8>,
    original_name: String,
    mime_type: Option<String>,
) -> AppResult<Workspace> {
    run_vault(vault, move |v| {
        v.set_workspace_icon_from_bytes(id, &bytes, &original_name, mime_type.as_deref())
    })
    .await
}

#[tauri::command]
pub async fn delete_workspace(vault: State<'_, SharedVault>, id: i64) -> AppResult<usize> {
    run_vault(vault, move |v| v.delete_workspace(id)).await
}

// ─── Channels ──────────────────────────────────────────────────────────────────

#[tauri::command]
pub async fn list_channels(
    vault: State<'_, SharedVault>,
    workspace_id: i64,
) -> AppResult<Vec<Channel>> {
    run_vault(vault, move |v| v.list_channels(workspace_id)).await
}

#[tauri::command]
pub async fn list_all_channels(vault: State<'_, SharedVault>) -> AppResult<Vec<Channel>> {
    run_vault(vault, |v| v.list_all_channels()).await
}

#[tauri::command]
pub async fn create_channel(
    vault: State<'_, SharedVault>,
    workspace_id: i64,
    name: String,
) -> AppResult<Channel> {
    run_vault(vault, move |v| v.create_channel(workspace_id, &name)).await
}

#[tauri::command]
pub async fn update_channel(
    vault: State<'_, SharedVault>,
    id: i64,
    name: String,
) -> AppResult<Channel> {
    run_vault(vault, move |v| v.update_channel(id, &name)).await
}

#[tauri::command]
pub async fn delete_channel(vault: State<'_, SharedVault>, id: i64) -> AppResult<usize> {
    run_vault(vault, move |v| v.delete_channel(id)).await
}

// ─── Notes & Attachments ───────────────────────────────────────────────────────

#[tauri::command]
pub async fn list_notes(vault: State<'_, SharedVault>, channel_id: i64) -> AppResult<Vec<Note>> {
    run_vault(vault, move |v| v.list_notes(channel_id)).await
}

#[tauri::command]
pub async fn create_note(
    vault: State<'_, SharedVault>,
    channel_id: i64,
    content: String,
    attachment_ids: Vec<String>,
) -> AppResult<Note> {
    run_vault(vault, move |v| {
        v.create_note(channel_id, &content, &attachment_ids)
    })
    .await
}

#[tauri::command]
pub async fn update_note(
    vault: State<'_, SharedVault>,
    id: i64,
    content: String,
) -> AppResult<Note> {
    run_vault(vault, move |v| v.update_note(id, &content)).await
}

#[tauri::command]
pub async fn toggle_pin_note(
    vault: State<'_, SharedVault>,
    id: i64,
    pinned: bool,
) -> AppResult<Note> {
    run_vault(vault, move |v| v.toggle_pin_note(id, pinned)).await
}

#[tauri::command]
pub async fn delete_note(vault: State<'_, SharedVault>, id: i64) -> AppResult<usize> {
    run_vault(vault, move |v| v.delete_note(id)).await
}

#[tauri::command]
pub async fn stage_attachment_file(
    vault: State<'_, SharedVault>,
    source_path: String,
) -> AppResult<Attachment> {
    run_vault(vault, move |v| {
        v.stage_attachment_from_file(&PathBuf::from(source_path))
    })
    .await
}

#[tauri::command]
pub async fn stage_attachment_bytes(
    vault: State<'_, SharedVault>,
    bytes: Vec<u8>,
    original_name: String,
    mime_type: Option<String>,
) -> AppResult<Attachment> {
    run_vault(vault, move |v| {
        v.stage_attachment_from_bytes(&bytes, &original_name, mime_type.as_deref())
    })
    .await
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
#[tauri::command]
pub async fn paste_clipboard_image(vault: State<'_, SharedVault>) -> AppResult<Option<Attachment>> {
    run_vault(vault, |v| {
        let mut clipboard = arboard::Clipboard::new()
            .map_err(|e| AppError::Clipboard(format!("Could not access clipboard: {}", e)))?;
        let img = match clipboard.get_image() {
            Ok(img) => img,
            Err(_) => return Ok(None),
        };

        if img.width == 0 || img.height == 0 {
            return Ok(None);
        }

        let mut png_bytes = Vec::new();
        let encoder = image::codecs::png::PngEncoder::new(Cursor::new(&mut png_bytes));
        encoder
            .write_image(
                img.bytes.as_ref(),
                img.width as u32,
                img.height as u32,
                ColorType::Rgba8.into(),
            )
            .map_err(|e| AppError::Media(format!("Failed to encode clipboard image: {}", e)))?;

        let name = format!("pasted_{}.png", Utc::now().format("%Y%m%d_%H%M%S"));
        let att = v.stage_attachment_from_bytes(&png_bytes, &name, Some("image/png"))?;
        Ok(Some(att))
    })
    .await
}

#[cfg(any(target_os = "android", target_os = "ios"))]
#[tauri::command]
pub async fn paste_clipboard_image(_vault: State<'_, SharedVault>) -> AppResult<Option<Attachment>> {
    // On mobile WebView, image pasting arrives via DOM ClipboardData files -> stage_attachment_bytes.
    Ok(None)
}

#[tauri::command]
pub async fn discard_attachment(
    vault: State<'_, SharedVault>,
    attachment_id: String,
) -> AppResult<()> {
    run_vault(vault, move |v| v.discard_attachment(&attachment_id)).await
}

// ─── Search & Preferences ──────────────────────────────────────────────────────

#[tauri::command]
pub async fn search_notes(
    vault: State<'_, SharedVault>,
    query: String,
    channel_id: Option<i64>,
    limit: Option<usize>,
) -> AppResult<Vec<SearchResult>> {
    run_vault(vault, move |v| {
        v.search_notes(&query, channel_id, limit.unwrap_or(50))
    })
    .await
}

#[tauri::command]
pub async fn get_preferences(vault: State<'_, SharedVault>) -> AppResult<Preferences> {
    run_vault(vault, |v| v.get_preferences()).await
}

#[tauri::command]
pub async fn update_preferences(
    vault: State<'_, SharedVault>,
    patch: serde_json::Map<String, serde_json::Value>,
) -> AppResult<Preferences> {
    run_vault(vault, move |v| v.update_preferences(&patch)).await
}

// ─── Markdown Export & Safe Opener ─────────────────────────────────────────────

#[tauri::command]
pub async fn export_channel_markdown(
    vault: State<'_, SharedVault>,
    channel_id: i64,
    dest_file: String,
) -> AppResult<ExportResult> {
    run_vault(vault, move |v| {
        v.export_channel_markdown(channel_id, &PathBuf::from(dest_file))
    })
    .await
}

#[tauri::command]
pub async fn export_workspace_markdown(
    vault: State<'_, SharedVault>,
    workspace_id: i64,
    dest_dir: String,
) -> AppResult<ExportResult> {
    run_vault(vault, move |v| {
        v.export_workspace_markdown(workspace_id, &PathBuf::from(dest_dir))
    })
    .await
}

#[tauri::command]
pub fn open_external_url(app: AppHandle, url: String) -> AppResult<()> {
    let trimmed = url.trim();
    let lower = trimmed.to_ascii_lowercase();
    if !(lower.starts_with("https://")
        || lower.starts_with("http://")
        || lower.starts_with("mailto:"))
    {
        return Err(AppError::Validation(
            "Only http://, https://, and mailto: links can be opened".to_string(),
        ));
    }
    app.opener()
        .open_url(trimmed, None::<&str>)
        .map_err(|e| AppError::Internal(format!("Could not open URL: {}", e)))?;
    Ok(())
}

#[tauri::command]
pub fn open_managed_media(
    app: AppHandle,
    vault: State<'_, SharedVault>,
    stored_name: String,
) -> AppResult<()> {
    let safe_path = vault.media().resolve_safe_path(&stored_name)?;
    app.opener()
        .open_path(safe_path.to_string_lossy().to_string(), None::<&str>)
        .map_err(|e| AppError::Internal(format!("Could not open attachment: {}", e)))?;
    Ok(())
}
