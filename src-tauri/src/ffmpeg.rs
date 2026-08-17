use std::path::Path;
use tauri::process::{Command as TauriCommand, CommandEvent};
use tokio::time::{timeout, Duration};

/// Spawn a sidecar command and collect its stdout/stderr, failing on non-zero exit.
async fn run_sidecar(name: &str, args: &[&str]) -> Result<String, String> {
    let (mut rx, mut child) = TauriCommand::new_sidecar(name)
        .map_err(|e| format!("sidecar '{name}' not found: {e}"))?
        .args(args)
        .spawn()
        .map_err(|e| format!("failed to spawn '{name}': {e}"))?;

    let mut out = String::new();
    let limit = if name == "ffprobe" {
        Duration::from_secs(30)
    } else {
        Duration::from_secs(60 * 60)
    };
    let receive = async {
        while let Some(event) = rx.recv().await {
            match event {
                CommandEvent::Stdout(bytes) => out.push_str(&String::from_utf8_lossy(&bytes)),
                CommandEvent::Stderr(bytes) => out.push_str(&String::from_utf8_lossy(&bytes)),
                CommandEvent::Terminated(payload) => {
                    if let Some(code) = payload.code {
                        if code != 0 {
                            child.kill().ok();
                            return Err(format!("'{name}' exited with code {code}:\n{out}"));
                        }
                    }
                    break;
                }
                _ => {}
            }
        }
        Ok::<(), String>(())
    };
    if timeout(limit, receive).await.is_err() {
        child.kill().ok();
        return Err(format!(
            "'{name}' timed out after {} seconds",
            limit.as_secs()
        ));
    }
    let _ = child.kill();
    Ok(out)
}

/// Query the duration (seconds) of an audio/video file via the FFprobe sidecar.
pub async fn probe_duration(audio_path: &str) -> Result<f64, String> {
    let out = run_sidecar(
        "ffprobe",
        &[
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            audio_path,
        ],
    )
    .await?;

    let duration = out
        .trim()
        .parse::<f64>()
        .map_err(|_| format!("could not parse duration from ffprobe output: '{out}'"))?;
    if !duration.is_finite() || duration <= 0.0 || duration > 2.0 * 60.0 * 60.0 {
        return Err(format!("invalid audio duration: {duration}"));
    }
    Ok(duration)
}

/// Encode the PNG frame sequence + audio into a final MP4 via the FFmpeg sidecar.
pub async fn encode(
    frames_dir: &Path,
    audio_path: &str,
    output_path: &Path,
    width: u32,
    height: u32,
    fps: u32,
) -> Result<(), String> {
    let pattern = frames_dir.join("frame_%06d.jpg");
    let pattern = pattern.to_string_lossy().into_owned();
    let output = output_path.to_string_lossy().into_owned();

    run_sidecar(
        "ffmpeg",
        &[
            "-y",
            "-framerate",
            &fps.to_string(),
            "-i",
            &pattern,
            "-i",
            audio_path,
            "-vf",
            &format!("scale={width}:{height}"),
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            "-r",
            &fps.to_string(),
            "-c:a",
            "aac",
            "-b:a",
            "192k",
            "-shortest",
            "-movflags",
            "+faststart",
            &output,
        ],
    )
    .await?;

    Ok(())
}
