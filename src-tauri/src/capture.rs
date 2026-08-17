use std::path::Path;
use std::process::Command as StdCommand;

use crate::utils;

/// Run the Playwright capture script (`scripts/render.mjs`) via Node.
///
/// The script reads the JSON config at `config_path`, drives a headless Chromium
/// to render each frame of the dual-pane layout, and writes PNGs into `frames_dir`.
pub fn run_capture(config_path: &Path, frames_dir: &Path) -> Result<(), String> {
    let script = utils::project_root().join("scripts").join("render.mjs");
    if !script.exists() {
        return Err(format!("capture script not found at {}", script.display()));
    }

    let output = StdCommand::new("node")
        .arg(&script)
        .arg(config_path)
        .arg(frames_dir)
        .output()
        .map_err(|e| format!("failed to spawn node: {e}. Is Node.js installed?"))?;

    if !output.status.success() {
        return Err(format!(
            "frame capture failed:\n{}",
            String::from_utf8_lossy(&output.stderr)
        ));
    }

    // Sanity check that frames were actually produced.
    let count = std::fs::read_dir(frames_dir)
        .map(|entries| {
            entries
                .filter(|e| {
                    e.as_ref()
                        .map(|p| p.file_name().to_string_lossy().starts_with("frame_"))
                        .unwrap_or(false)
                })
                .count()
        })
        .unwrap_or(0);

    if count == 0 {
        return Err(
            "frame capture produced no images. Check the simulation/audio paths and Playwright install."
                .to_string(),
        );
    }

    Ok(())
}
