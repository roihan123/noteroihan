use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Workspace {
    pub id: i64,
    pub name: String,
    pub icon_attachment_id: Option<String>,
    pub icon_url: Option<String>,
    pub position: i64,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Channel {
    pub id: i64,
    pub workspace_id: i64,
    pub name: String,
    pub channel_type: String,
    pub position: i64,
    pub created_at: String,
    pub note_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Attachment {
    pub id: String,
    pub note_id: Option<i64>,
    pub original_name: String,
    pub stored_name: String,
    pub mime_type: String,
    pub size_bytes: i64,
    pub media_url: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Note {
    pub id: i64,
    pub channel_id: i64,
    pub content: String,
    pub timestamp: String,
    pub updated_at: Option<String>,
    pub is_edited: bool,
    pub is_pinned: bool,
    pub attachments: Vec<Attachment>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SearchResult {
    pub note_id: i64,
    pub channel_id: i64,
    pub channel_name: String,
    pub workspace_id: i64,
    pub workspace_name: String,
    pub content: String,
    pub timestamp: String,
    pub is_pinned: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Preferences {
    pub theme: String,
    pub font_size: String,
    pub accent_color: String,
    pub user_status: String,
    pub minimize_to_tray: bool,
    pub last_workspace_id: Option<i64>,
    pub last_channel_id: Option<i64>,
}

impl Default for Preferences {
    fn default() -> Self {
        Self {
            theme: "dark".to_string(),
            font_size: "15px".to_string(),
            accent_color: "#5b6cf9".to_string(),
            user_status: "Online".to_string(),
            minimize_to_tray: true,
            last_workspace_id: None,
            last_channel_id: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ExportResult {
    pub path: String,
    pub note_count: usize,
    pub file_count: usize,
    pub attachment_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct BootstrapPayload {
    pub workspaces: Vec<Workspace>,
    pub preferences: Preferences,
    pub migrated_from_legacy: bool,
}
