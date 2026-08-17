use std::path::{Path, PathBuf};

/// Resolve the project root used to locate the capture script and assets.
///
/// - During `tauri dev` this is `<crate>/..` (the workspace root, via the
///   `CARGO_MANIFEST_DIR` env var the build sets).
/// - In a bundled application we fall back to the directory of the running
///   executable, where the render script should be deployed as a resource.
pub fn project_root() -> PathBuf {
    if let Ok(manifest) = std::env::var("CARGO_MANIFEST_DIR") {
        if let Some(parent) = Path::new(&manifest).parent() {
            return parent.to_path_buf();
        }
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            return dir.to_path_buf();
        }
    }
    PathBuf::from(".")
}
