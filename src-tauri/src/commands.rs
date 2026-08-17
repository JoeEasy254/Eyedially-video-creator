use serde::Deserialize;
use std::path::PathBuf;

use crate::capture;
use crate::ffmpeg;

#[derive(Debug, Deserialize)]
pub struct GenerateInput {
    /// Absolute path to the simulation .mp4
    pub sim_path: String,
    /// Absolute path to the narration .mp3 / .wav
    pub audio_path: String,
    /// TypeScript source code string to scroll
    pub code: String,
    /// Target canvas width in pixels (from the selected preset)
    pub width: u32,
    /// Target canvas height in pixels (from the selected preset)
    pub height: u32,
    /// Frames per second for the output video
    pub fps: u32,
    /// Optional explicit output path; defaults to a temp file when omitted
    pub output_path: Option<String>,
}

#[tauri::command]
pub async fn generate_video(input: GenerateInput) -> Result<String, String> {
    if input.sim_path.trim().is_empty() || input.audio_path.trim().is_empty() {
        return Err("Simulation video and narration audio paths are required.".into());
    }
    if input.code.trim().is_empty() {
        return Err("Source code is required.".into());
    }

    let work_dir = std::env::temp_dir().join("eyedially");
    std::fs::create_dir_all(&work_dir).map_err(|e| e.to_string())?;

    let frames_dir = work_dir.join("frames");
    // Clean any previous frames so stale images don't leak into the new render.
    if frames_dir.exists() {
        std::fs::remove_dir_all(&frames_dir).map_err(|e| e.to_string())?;
    }
    std::fs::create_dir_all(&frames_dir).map_err(|e| e.to_string())?;

    // 1. Master clock: narration duration.
    let duration = ffmpeg::probe_duration(&input.audio_path).await?;
    if duration <= 0.0 {
        return Err("Could not determine a positive audio duration.".into());
    }

    // 2. Write the render configuration consumed by the capture script.
    let config_path = work_dir.join("render-config.json");
    let config = serde_json::json!({
        "simPath": input.sim_path,
        "audioPath": input.audio_path,
        "code": input.code,
        "duration": duration,
        "width": input.width,
        "height": input.height,
        "fps": input.fps,
    });
    std::fs::write(&config_path, serde_json::to_string_pretty(&config).unwrap())
        .map_err(|e| e.to_string())?;

    // 3. Capture frames via headless Chromium.
    capture::run_capture(&config_path, &frames_dir)?;

    // 4. Composite frames + audio into the final MP4.
    let output_path: PathBuf = match &input.output_path {
        Some(p) => {
            let pb = PathBuf::from(p);
            if let Some(parent) = pb.parent() {
                std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }
            pb
        }
        None => work_dir.join("eyedially-output.mp4"),
    };

    ffmpeg::encode(
        &frames_dir,
        &input.audio_path,
        &output_path,
        input.width,
        input.height,
        input.fps,
    )
    .await?;

    Ok(output_path.to_string_lossy().into_owned())
}
