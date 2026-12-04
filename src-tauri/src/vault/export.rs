use std::fs;
use std::path::Path;

use crate::error::AppResult;
use crate::media::MediaVault;
use crate::models::{Channel, ExportResult, Note, Workspace};

/// Formats a channel and its notes into clean, readable Markdown, copying referenced attachments
/// alongside the exported file so images and links work offline in any Markdown viewer.
pub fn write_channel_markdown(
    workspace_name: &str,
    channel: &Channel,
    notes: &[Note],
    media_vault: &MediaVault,
    dest_file: &Path,
) -> AppResult<ExportResult> {
    if let Some(parent) = dest_file.parent() {
        fs::create_dir_all(parent)?;
    }

    let stem = dest_file
        .file_stem()
        .and_then(|s| s.to_str())
        .filter(|s| !s.is_empty())
        .unwrap_or("channel");
    let assets_folder_name = format!("{}_assets", sanitize_slug(stem));
    let assets_dir = dest_file
        .parent()
        .unwrap_or_else(|| Path::new("."))
        .join(&assets_folder_name);

    let (markdown, attachment_count) = render_channel_markdown(
        workspace_name,
        channel,
        notes,
        media_vault,
        &assets_dir,
        &assets_folder_name,
    )?;

    fs::write(dest_file, markdown)?;

    Ok(ExportResult {
        path: dest_file.to_string_lossy().to_string(),
        note_count: notes.len(),
        file_count: 1,
        attachment_count,
    })
}

/// Exports every channel in a workspace to a dedicated directory of `.md` files plus a shared `assets/` folder.
pub fn write_workspace_markdown(
    workspace: &Workspace,
    channels_with_notes: &[(Channel, Vec<Note>)],
    media_vault: &MediaVault,
    dest_root: &Path,
) -> AppResult<ExportResult> {
    let export_dir = dest_root.join(sanitize_slug(&workspace.name));
    fs::create_dir_all(&export_dir)?;

    let assets_dir = export_dir.join("assets");
    let mut total_notes = 0usize;
    let mut total_files = 0usize;
    let mut total_attachments = 0usize;
    let mut used_slugs = std::collections::HashSet::new();

    for (channel, notes) in channels_with_notes {
        let base_slug = sanitize_slug(&channel.name);
        let mut unique_slug = base_slug.clone();
        let mut suffix = 2usize;
        while !used_slugs.insert(unique_slug.clone()) {
            unique_slug = format!("{}-{}", base_slug, suffix);
            suffix += 1;
        }
        let filename = format!("{}.md", unique_slug);
        let dest_file = export_dir.join(filename);
        let (markdown, copied) = render_channel_markdown(
            &workspace.name,
            channel,
            notes,
            media_vault,
            &assets_dir,
            "assets",
        )?;
        fs::write(&dest_file, markdown)?;
        total_notes += notes.len();
        total_files += 1;
        total_attachments += copied;
    }

    Ok(ExportResult {
        path: export_dir.to_string_lossy().to_string(),
        note_count: total_notes,
        file_count: total_files,
        attachment_count: total_attachments,
    })
}

fn render_channel_markdown(
    workspace_name: &str,
    channel: &Channel,
    notes: &[Note],
    media_vault: &MediaVault,
    assets_dir: &Path,
    relative_assets_prefix: &str,
) -> AppResult<(String, usize)> {
    let mut out = String::new();
    out.push_str(&format!("# {} / #{}\n\n", workspace_name, channel.name));
    out.push_str(&format!(
        "_Exported from Noteroihan — {} note{}_\n\n",
        notes.len(),
        if notes.len() == 1 { "" } else { "s" }
    ));

    let mut current_date = String::new();
    let mut copied_attachments = 0usize;

    for note in notes {
        let date_part = note
            .timestamp
            .split('T')
            .next()
            .unwrap_or(&note.timestamp)
            .to_string();

        if date_part != current_date {
            if !current_date.is_empty() {
                out.push('\n');
            }
            out.push_str(&format!("## {}\n\n", date_part));
            current_date = date_part;
        }

        let time_part = note
            .timestamp
            .split('T')
            .nth(1)
            .map(|t| t.trim_end_matches('Z'))
            .unwrap_or("");

        let mut badges = Vec::new();
        if note.is_pinned {
            badges.push("Pinned");
        }
        if note.is_edited {
            badges.push("Edited");
        }
        let badge_suffix = if badges.is_empty() {
            String::new()
        } else {
            format!(" · _{}_", badges.join(", "))
        };

        out.push_str(&format!("### `{}`{}\n\n", time_part, badge_suffix));

        if !note.content.trim().is_empty() {
            out.push_str(note.content.trim_end());
            out.push_str("\n\n");
        }

        for att in &note.attachments {
            if let Ok(src_path) = media_vault.resolve_safe_path(&att.stored_name) {
                fs::create_dir_all(assets_dir)?;
                let dest_asset = assets_dir.join(&att.stored_name);
                if !dest_asset.exists() {
                    fs::copy(&src_path, &dest_asset)?;
                }
                copied_attachments += 1;
                let rel_link = format!("{}/{}", relative_assets_prefix, att.stored_name);
                if att.mime_type.starts_with("image/") {
                    out.push_str(&format!("![{}]({})\n\n", att.original_name, rel_link));
                } else {
                    out.push_str(&format!("[{}]({})\n\n", att.original_name, rel_link));
                }
            }
        }
    }

    Ok((out, copied_attachments))
}

pub fn sanitize_slug(input: &str) -> String {
    let slug: String = input
        .trim()
        .to_ascii_lowercase()
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
                c
            } else if c.is_whitespace() {
                '-'
            } else {
                '_'
            }
        })
        .collect();
    let trimmed = slug.trim_matches(|c| c == '-' || c == '_');
    if trimmed.is_empty() {
        "export".to_string()
    } else {
        trimmed.to_string()
    }
}
