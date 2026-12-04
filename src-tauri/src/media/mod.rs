use std::fs;
use std::path::{Path, PathBuf};

use sha2::{Digest, Sha256};

use crate::error::{AppError, AppResult};

/// Maximum single attachment size (250 MB) to guard against accidental runaway reads.
pub const MAX_ATTACHMENT_BYTES: u64 = 250 * 1024 * 1024;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct StoredMedia {
    pub original_name: String,
    pub stored_name: String,
    pub mime_type: String,
    pub size_bytes: i64,
    pub sha256: String,
}

#[derive(Debug, Clone)]
pub struct MediaVault {
    media_dir: PathBuf,
}

impl MediaVault {
    pub fn new(media_dir: PathBuf) -> AppResult<Self> {
        fs::create_dir_all(&media_dir)?;
        Ok(Self { media_dir })
    }

    pub fn media_dir(&self) -> &Path {
        &self.media_dir
    }

    /// Returns the platform-appropriate custom protocol URL for WebView consumption.
    /// Windows (WebView2) and Android (Android WebView) both route custom schemes via `http://<scheme>.localhost/`.
    pub fn media_url_for(stored_name: &str) -> String {
        #[cfg(any(target_os = "windows", target_os = "android"))]
        {
            format!("http://nmedia.localhost/{}", stored_name)
        }
        #[cfg(not(any(target_os = "windows", target_os = "android")))]
        {
            format!("nmedia://localhost/{}", stored_name)
        }
    }

    /// Validates that a stored filename contains no traversal sequences and resolves to a regular file inside `media_dir`.
    pub fn resolve_safe_path(&self, stored_name: &str) -> AppResult<PathBuf> {
        if stored_name.is_empty()
            || stored_name == "."
            || stored_name == ".."
            || stored_name.starts_with('.')
            || stored_name.len() > 128
            || stored_name.contains("..")
            || !stored_name
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '_' || c == '-')
        {
            return Err(AppError::Media(format!(
                "Invalid media identifier: {}",
                stored_name
            )));
        }

        let canonical_root = self.media_dir.canonicalize()?;
        let candidate = self.media_dir.join(stored_name);
        if !candidate.is_file() {
            return Err(AppError::NotFound(format!(
                "Media file not found: {}",
                stored_name
            )));
        }

        let canonical_candidate = candidate.canonicalize()?;
        if canonical_candidate == canonical_root
            || !canonical_candidate.starts_with(&canonical_root)
            || !canonical_candidate.is_file()
        {
            return Err(AppError::Media(
                "Attempted path escape outside media directory".to_string(),
            ));
        }

        Ok(canonical_candidate)
    }

    /// Copies a file from disk into the content-addressed media directory.
    pub fn ingest_file(&self, source_path: &Path) -> AppResult<StoredMedia> {
        let meta = fs::metadata(source_path).map_err(|e| {
            AppError::Media(format!(
                "Cannot read source file '{}': {}",
                source_path.display(),
                e
            ))
        })?;

        if !meta.is_file() {
            return Err(AppError::Validation(
                "Selected path is not a regular file".to_string(),
            ));
        }

        if meta.len() > MAX_ATTACHMENT_BYTES {
            return Err(AppError::Validation(format!(
                "File exceeds the {} MB limit",
                MAX_ATTACHMENT_BYTES / (1024 * 1024)
            )));
        }

        let bytes = fs::read(source_path)?;
        let original_name = source_path
            .file_name()
            .and_then(|n| n.to_str())
            .filter(|s| !s.trim().is_empty())
            .unwrap_or("attachment.bin")
            .to_string();

        self.ingest_bytes(&bytes, &original_name, None)
    }

    /// Stores raw bytes into the content-addressed media directory (deduplicated by SHA-256).
    pub fn ingest_bytes(
        &self,
        bytes: &[u8],
        original_name: &str,
        mime_hint: Option<&str>,
    ) -> AppResult<StoredMedia> {
        if bytes.is_empty() {
            return Err(AppError::Validation("Cannot store empty file".to_string()));
        }
        if bytes.len() as u64 > MAX_ATTACHMENT_BYTES {
            return Err(AppError::Validation(format!(
                "File exceeds the {} MB limit",
                MAX_ATTACHMENT_BYTES / (1024 * 1024)
            )));
        }

        let mut hasher = Sha256::new();
        hasher.update(bytes);
        let sha256 = format!("{:x}", hasher.finalize());

        let sanitized_name = sanitize_display_name(original_name);
        let ext = extract_safe_extension(&sanitized_name, mime_hint);
        let stored_name = format!("{}.{}", &sha256[..24], ext);

        let dest_path = self.media_dir.join(&stored_name);
        if !dest_path.exists() {
            let tmp_path = self
                .media_dir
                .join(format!(".tmp_{}_{}", uuid::Uuid::new_v4(), stored_name));
            fs::write(&tmp_path, bytes)?;
            // Ignore race if another thread wrote the identical content-addressed file simultaneously.
            if let Err(err) = fs::rename(&tmp_path, &dest_path) {
                if !dest_path.exists() {
                    let _ = fs::remove_file(&tmp_path);
                    return Err(err.into());
                }
                let _ = fs::remove_file(&tmp_path);
            }
        }

        let mime_type = mime_hint
            .filter(|s| !s.trim().is_empty())
            .map(ToOwned::to_owned)
            .unwrap_or_else(|| {
                mime_guess::from_path(&sanitized_name)
                    .first_or_octet_stream()
                    .essence_str()
                    .to_string()
            });

        Ok(StoredMedia {
            original_name: sanitized_name,
            stored_name,
            mime_type,
            size_bytes: bytes.len() as i64,
            sha256,
        })
    }

    /// Removes managed files that are no longer referenced anywhere in SQLite.
    pub fn remove_files(&self, stored_names: &[String]) -> usize {
        let mut removed = 0usize;
        for name in stored_names {
            if let Ok(path) = self.resolve_safe_path(name) {
                if fs::remove_file(path).is_ok() {
                    removed += 1;
                }
            }
        }
        removed
    }
}

fn sanitize_display_name(raw: &str) -> String {
    let trimmed = raw.trim();
    let base = Path::new(trimmed)
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("attachment");
    let cleaned: String = base
        .chars()
        .filter(|c| !c.is_control() && *c != '/' && *c != '\\')
        .take(180)
        .collect();
    if cleaned.is_empty() {
        "attachment.bin".to_string()
    } else {
        cleaned
    }
}

fn extract_safe_extension(file_name: &str, mime_hint: Option<&str>) -> String {
    if let Some(ext) = Path::new(file_name).extension().and_then(|e| e.to_str()) {
        let clean: String = ext
            .chars()
            .filter(|c| c.is_ascii_alphanumeric())
            .take(10)
            .collect::<String>()
            .to_ascii_lowercase();
        if !clean.is_empty() {
            return clean;
        }
    }

    match mime_hint.unwrap_or_default() {
        "image/png" => "png".to_string(),
        "image/jpeg" => "jpg".to_string(),
        "image/gif" => "gif".to_string(),
        "image/webp" => "webp".to_string(),
        "video/mp4" => "mp4".to_string(),
        "video/webm" => "webm".to_string(),
        "audio/mpeg" => "mp3".to_string(),
        "audio/wav" => "wav".to_string(),
        "audio/ogg" => "ogg".to_string(),
        "application/pdf" => "pdf".to_string(),
        _ => "bin".to_string(),
    }
}

/// Decodes basic percent-encoded sequences (e.g. `%20`) in legacy `file:///` URLs.
pub fn percent_decode(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let Ok(hex_str) = std::str::from_utf8(&bytes[i + 1..i + 3]) {
                if let Ok(val) = u8::from_str_radix(hex_str, 16) {
                    out.push(val);
                    i += 3;
                    continue;
                }
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// Converts a legacy `file:///C:/foo/bar.png` or `file:///home/foo.png` URL into a native `PathBuf`.
pub fn file_url_to_path(url: &str) -> Option<PathBuf> {
    let rest = url
        .strip_prefix("file:///")
        .or_else(|| url.strip_prefix("file://"))?;
    let decoded = percent_decode(rest);

    #[cfg(target_os = "windows")]
    {
        // Strip accidental leading slash before drive letter (e.g. `/C:/Users/...`)
        let normalized = if decoded.len() >= 3
            && decoded.starts_with('/')
            && decoded.as_bytes()[2] == b':'
        {
            &decoded[1..]
        } else {
            decoded.as_str()
        };
        Some(PathBuf::from(normalized.replace('/', "\\")))
    }

    #[cfg(not(target_os = "windows"))]
    {
        if decoded.starts_with('/') {
            Some(PathBuf::from(decoded))
        } else {
            Some(PathBuf::from(format!("/{}", decoded)))
        }
    }
}

/// Extracts legacy `file://...` URLs from Electron v1 note text.
/// Returns `(cleaned_text, extracted_raw_urls_with_paths)`.
pub fn extract_legacy_file_urls(content: &str) -> (String, Vec<(String, PathBuf)>) {
    const KNOWN_EXTS: &[&str] = &[
        ".jpeg", ".jpg", ".gif", ".png", ".webp", ".mp4", ".webm", ".mp3", ".wav", ".ogg", ".pdf",
        ".zip", ".txt", ".md",
    ];

    let mut found = Vec::new();
    let mut result = String::with_capacity(content.len());
    let mut cursor = 0;

    while let Some(rel_start) = content[cursor..].find("file://") {
        let start = cursor + rel_start;
        result.push_str(&content[cursor..start]);

        let slice = &content[start..];
        let lower = slice.to_ascii_lowercase();

        // Bound the scan to the current line or before the next `file://` occurrence
        let next_boundary = slice[7..]
            .find("file://")
            .map(|i| i + 7)
            .into_iter()
            .chain(slice.find('\n'))
            .chain(slice.find('\r'))
            .min()
            .unwrap_or(slice.len());

        let bounded_lower = &lower[..next_boundary];
        let mut matched_end: Option<usize> = None;

        for ext in KNOWN_EXTS {
            if let Some(pos) = bounded_lower.find(ext) {
                let end = pos + ext.len();
                let next_char = slice[end..].chars().next();
                let valid_delimiter = match next_char {
                    None => true,
                    Some(c) => c.is_whitespace() || matches!(c, ')' | ']' | ',' | ';' | '"' | '\''),
                };
                if valid_delimiter {
                    matched_end = Some(match matched_end {
                        Some(prev) => prev.min(end),
                        None => end,
                    });
                }
            }
        }

        if let Some(end) = matched_end {
            let raw_url = &slice[..end];
            if let Some(path) = file_url_to_path(raw_url) {
                found.push((raw_url.to_string(), path));
            } else {
                result.push_str(raw_url);
            }
            cursor = start + end;
        } else {
            // Take until whitespace if unknown extension
            let token_end = slice
                .find(char::is_whitespace)
                .unwrap_or(slice.len());
            let raw_url = &slice[..token_end];
            if let Some(path) = file_url_to_path(raw_url) {
                found.push((raw_url.to_string(), path));
            } else {
                result.push_str(raw_url);
            }
            cursor = start + token_end;
        }
    }

    result.push_str(&content[cursor..]);
    let cleaned = result
        .lines()
        .map(|l| l.trim_end())
        .collect::<Vec<_>>()
        .join("\n")
        .trim()
        .to_string();

    (cleaned, found)
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    #[test]
    fn ingests_and_deduplicates_bytes_safely() {
        let dir = TempDir::new().unwrap();
        let vault = MediaVault::new(dir.path().join("media")).unwrap();

        let first = vault
            .ingest_bytes(b"hello-image-bytes", "screenshot.png", Some("image/png"))
            .unwrap();
        let second = vault
            .ingest_bytes(b"hello-image-bytes", "copy.png", Some("image/png"))
            .unwrap();

        assert_eq!(first.stored_name, second.stored_name);
        assert_eq!(first.sha256, second.sha256);
        assert!(vault.resolve_safe_path(&first.stored_name).is_ok());
    }

    #[test]
    fn blocks_path_traversal_on_resolve() {
        let dir = TempDir::new().unwrap();
        let vault = MediaVault::new(dir.path().join("media")).unwrap();

        assert!(vault.resolve_safe_path(".").is_err());
        assert!(vault.resolve_safe_path("..").is_err());
        assert!(vault.resolve_safe_path("../secret.txt").is_err());
        assert!(vault.resolve_safe_path("..\\secret.txt").is_err());
        assert!(vault.resolve_safe_path("sub/file.png").is_err());
        assert!(vault.resolve_safe_path(".hidden").is_err());
        assert!(vault.resolve_safe_path("").is_err());
    }

    #[test]
    fn extracts_legacy_file_urls_with_spaces_and_preserves_prose() {
        let content =
            "Check this diagram file:///C:/Users/kiagu/My%20Docs/pasted_image_1.png and also this";
        let (cleaned, items) = extract_legacy_file_urls(content);

        assert_eq!(items.len(), 1);
        assert_eq!(
            items[0].0,
            "file:///C:/Users/kiagu/My%20Docs/pasted_image_1.png"
        );
        assert_eq!(cleaned, "Check this diagram  and also this");
    }

    #[test]
    fn extracts_multiple_legacy_urls_without_greedy_swallow() {
        let content = "file:///C:/a/one.png note text file:///C:/a/two.jpg";
        let (cleaned, items) = extract_legacy_file_urls(content);

        assert_eq!(items.len(), 2);
        assert_eq!(items[0].0, "file:///C:/a/one.png");
        assert_eq!(items[1].0, "file:///C:/a/two.jpg");
        assert_eq!(cleaned, "note text");
    }
}
