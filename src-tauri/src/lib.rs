pub mod commands;
pub mod error;
pub mod media;
pub mod models;
pub mod vault;

use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::sync::Arc;

use tauri::http::{header, Request, Response, StatusCode};
#[cfg(desktop)]
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
#[cfg(desktop)]
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
#[cfg(desktop)]
use tauri::{Emitter, WindowEvent};
use tauri::{AppHandle, Manager};

use crate::media::percent_decode;
use crate::vault::migrations::legacy_electron_db_path;
use crate::vault::VaultStore;

#[cfg(desktop)]
fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

#[cfg(desktop)]
fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let show_item = MenuItem::with_id(app, "tray-show", "Show Noteroihan", true, None::<&str>)?;
    let quick_item = MenuItem::with_id(app, "tray-quick", "New Quick Note", true, None::<&str>)?;
    let sep = PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItem::with_id(app, "tray-quit", "Quit Noteroihan", true, None::<&str>)?;

    let menu = Menu::with_items(app, &[&show_item, &quick_item, &sep, &quit_item])?;

    let mut builder = TrayIconBuilder::with_id("main-tray")
        .menu(&menu)
        .tooltip("Noteroihan — Personal Notes")
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "tray-show" => show_main_window(app),
            "tray-quick" => {
                show_main_window(app);
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.emit("noteroihan://quick-capture", ());
                }
            }
            "tray-quit" => {
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main_window(tray.app_handle());
            }
        });

    if let Some(icon) = app.default_window_icon().cloned() {
        builder = builder.icon(icon);
    }

    builder.build(app)?;
    Ok(())
}

/// Serves app-managed media files strictly from `<appData>/media/` with capped HTTP Range support
/// so images, `<video>`, and `<audio>` playback + seeking work without disabling webSecurity.
fn handle_nmedia_request(app: &AppHandle, request: Request<Vec<u8>>) -> Response<Vec<u8>> {
    const MAX_RANGE_CHUNK: u64 = 4 * 1024 * 1024; // 4 MiB max per Range slice

    let raw_path = request.uri().path().trim_start_matches('/');
    let stored_name = percent_decode(raw_path);

    let Some(vault) = app.try_state::<Arc<VaultStore>>() else {
        return Response::builder()
            .status(StatusCode::SERVICE_UNAVAILABLE)
            .body(Vec::new())
            .unwrap_or_default();
    };
    let safe_path = match vault.media().resolve_safe_path(&stored_name) {
        Ok(p) => p,
        Err(_) => {
            return Response::builder()
                .status(StatusCode::NOT_FOUND)
                .body(Vec::new())
                .unwrap_or_default();
        }
    };

    let mut file = match File::open(&safe_path) {
        Ok(f) => f,
        Err(_) => {
            return Response::builder()
                .status(StatusCode::INTERNAL_SERVER_ERROR)
                .body(Vec::new())
                .unwrap_or_default();
        }
    };

    let total_len = match file.metadata() {
        Ok(m) => m.len(),
        Err(_) => {
            return Response::builder()
                .status(StatusCode::INTERNAL_SERVER_ERROR)
                .body(Vec::new())
                .unwrap_or_default();
        }
    };

    let guessed_mime = mime_guess::from_path(&safe_path)
        .first_or_octet_stream()
        .essence_str()
        .to_string();
    // Never serve active HTML/JS directly inside the media origin
    let mime = if matches!(
        guessed_mime.as_str(),
        "text/html" | "application/xhtml+xml" | "application/javascript" | "text/javascript"
    ) {
        "application/octet-stream".to_string()
    } else {
        guessed_mime
    };

    if let Some(range_val) = request
        .headers()
        .get(header::RANGE)
        .and_then(|v| v.to_str().ok())
    {
        let Some((start, raw_end)) = parse_byte_range(range_val, total_len) else {
            return Response::builder()
                .status(StatusCode::RANGE_NOT_SATISFIABLE)
                .header(header::CONTENT_RANGE, format!("bytes */{}", total_len))
                .header("X-Content-Type-Options", "nosniff")
                .body(Vec::new())
                .unwrap_or_default();
        };

        let end = raw_end.min(start.saturating_add(MAX_RANGE_CHUNK - 1));
        let chunk_len = (end - start + 1) as usize;
        let mut buf = vec![0u8; chunk_len];
        if file.seek(SeekFrom::Start(start)).is_ok() && file.read_exact(&mut buf).is_ok() {
            return Response::builder()
                .status(StatusCode::PARTIAL_CONTENT)
                .header(header::CONTENT_TYPE, &mime)
                .header(header::ACCEPT_RANGES, "bytes")
                .header(
                    header::CONTENT_RANGE,
                    format!("bytes {}-{}/{}", start, end, total_len),
                )
                .header(header::CONTENT_LENGTH, chunk_len.to_string())
                .header(header::CACHE_CONTROL, "public, max-age=31536000, immutable")
                .header("X-Content-Type-Options", "nosniff")
                .body(buf)
                .unwrap_or_default();
        }
    }

    let mut buf = Vec::with_capacity(total_len as usize);
    if file.read_to_end(&mut buf).is_err() {
        return Response::builder()
            .status(StatusCode::INTERNAL_SERVER_ERROR)
            .body(Vec::new())
            .unwrap_or_default();
    }

    Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, &mime)
        .header(header::ACCEPT_RANGES, "bytes")
        .header(header::CONTENT_LENGTH, buf.len().to_string())
        .header(header::CACHE_CONTROL, "public, max-age=31536000, immutable")
        .header("X-Content-Type-Options", "nosniff")
        .body(buf)
        .unwrap_or_default()
}

fn parse_byte_range(header_val: &str, total_len: u64) -> Option<(u64, u64)> {
    if total_len == 0 {
        return None;
    }
    let range_spec = header_val.strip_prefix("bytes=")?;
    let first = range_spec.split(',').next()?.trim();
    let (start_str, end_str) = first.split_once('-')?;

    let (start, end): (u64, u64) = if start_str.is_empty() {
        let suffix: u64 = end_str.parse().ok()?;
        if suffix == 0 {
            return None;
        }
        (total_len.saturating_sub(suffix), total_len - 1)
    } else {
        let s: u64 = start_str.parse().ok()?;
        let e: u64 = if end_str.is_empty() {
            total_len - 1
        } else {
            end_str.parse::<u64>().ok()?.min(total_len - 1)
        };
        (s, e)
    };

    if start > end || start >= total_len {
        return None;
    }
    Some((start, end))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .register_uri_scheme_protocol("nmedia", |ctx, request| {
            handle_nmedia_request(ctx.app_handle(), request)
        })
        .setup(|app| {
            let data_dir = app.path().app_data_dir()?;
            let db_path = data_dir.join("noteroihan.db");
            let media_dir = data_dir.join("media");
            let legacy_db = legacy_electron_db_path();

            let store = VaultStore::open(&db_path, &media_dir, legacy_db.as_deref())
                .map_err(|e| Box::new(e) as Box<dyn std::error::Error>)?;
            app.manage(Arc::new(store));

            #[cfg(desktop)]
            if let Err(err) = setup_tray(app.handle()) {
                eprintln!("Tray icon setup warning: {}", err);
            }

            Ok(())
        });

    #[cfg(desktop)]
    let builder = builder.on_window_event(|window, event| {
        if let WindowEvent::CloseRequested { api, .. } = event {
            let minimize_to_tray = window
                .app_handle()
                .try_state::<Arc<VaultStore>>()
                .and_then(|v| v.get_preferences().ok())
                .map(|p| p.minimize_to_tray)
                .unwrap_or(true);
            if minimize_to_tray {
                api.prevent_close();
                let _ = window.hide();
            }
        }
    });

    builder
        .invoke_handler(tauri::generate_handler![
            commands::bootstrap,
            commands::list_workspaces,
            commands::create_workspace,
            commands::update_workspace,
            commands::set_workspace_icon,
            commands::set_workspace_icon_bytes,
            commands::delete_workspace,
            commands::list_channels,
            commands::list_all_channels,
            commands::create_channel,
            commands::update_channel,
            commands::delete_channel,
            commands::list_notes,
            commands::create_note,
            commands::update_note,
            commands::toggle_pin_note,
            commands::delete_note,
            commands::stage_attachment_file,
            commands::stage_attachment_bytes,
            commands::paste_clipboard_image,
            commands::discard_attachment,
            commands::search_notes,
            commands::get_preferences,
            commands::update_preferences,
            commands::export_channel_markdown,
            commands::export_workspace_markdown,
            commands::open_external_url,
            commands::open_managed_media,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Noteroihan");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_http_byte_ranges_correctly() {
        assert_eq!(parse_byte_range("bytes=0-99", 1000), Some((0, 99)));
        assert_eq!(parse_byte_range("bytes=500-", 1000), Some((500, 999)));
        assert_eq!(parse_byte_range("bytes=-200", 1000), Some((800, 999)));
        assert_eq!(parse_byte_range("bytes=0-5000", 1000), Some((0, 999)));
        assert_eq!(parse_byte_range("bytes=1000-1200", 1000), None);
    }
}
