// Shared video-generation engine used by both the Vite dev-server endpoint
// and the standalone test harness. Runs the same pipeline as the Tauri Rust
// command: probe duration -> capture frames via Playwright -> encode with ffmpeg.
import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const BIN = path.join(ROOT, "src-tauri", "binaries");
const FFMPEG = path.join(BIN, "ffmpeg-x86_64-unknown-linux-gnu");
const FFPROBE = path.join(BIN, "ffprobe-x86_64-unknown-linux-gnu");
const RENDER = path.join(ROOT, "scripts", "render.mjs");

export function runCommand(cmd, args, { timeoutMs = 10 * 60 * 1000, onLine } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"] });
    let err = "";
    let settled = false;
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      finish(new Error(`${cmd} timed out after ${Math.round(timeoutMs / 1000)}s`));
    }, timeoutMs);
    const finish = (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      error ? reject(error) : resolve();
    };
    child.stdout.on("data", () => {});
    let pending = "";
    child.stderr.on("data", (d) => {
      const text = String(d);
      err += text;
      pending += text;
      const lines = pending.split(/\r?\n/);
      pending = lines.pop() || "";
      for (const line of lines) if (line.trim()) onLine?.(line.trim());
    });
    child.on("error", finish);
    child.on("close", (code, signal) => {
      if (code === 0) finish();
      else finish(new Error(err.trim() || `${cmd} exited ${code ?? signal}`));
    });
  });
}

export async function probeDuration(file, onProgress) {
  return new Promise((resolve, reject) => {
    const c = spawn(
      FFPROBE,
      ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", file],
      { stdio: ["ignore", "pipe", "pipe"] }
    );
    let s = "";
    let settled = false;
    const timer = setTimeout(() => {
      c.kill("SIGKILL");
      finish(new Error("ffprobe timed out after 30s"));
    }, 30_000);
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      error ? reject(error) : resolve(value);
    };
    c.stdout.on("data", (d) => (s += d));
    c.stderr.on("data", () => {});
    c.on("error", finish);
    c.on("close", (code) => {
      if (code !== 0) return finish(new Error(`ffprobe exited with code ${code}`));
      const duration = parseFloat(s.trim());
      if (!Number.isFinite(duration) || duration <= 0 || duration > 2 * 60 * 60) {
        return finish(new Error(`Invalid audio duration for ${file}`));
      }
      onProgress?.(duration);
      finish(null, duration);
    });
  });
}

export async function runGenerate({
  simPath,
  audioPath,
  code,
  width,
  height,
  fps,
  outputPath,
  onProgress,
}) {
  // Chromium capture is the expensive stage. Capture at a practical rate and
  // let ffmpeg duplicate frames to the requested delivery FPS.
  const captureFps = Math.min(fps, 20);
  onProgress?.({ stage: "probe", detail: "Probing audio duration…" });
  const duration = await probeDuration(audioPath, (seconds) =>
    onProgress?.({ stage: "probe", detail: `Audio duration: ${seconds.toFixed(2)}s` })
  );
  const simFrameCount = Math.max(1, Math.ceil(duration * captureFps));
  const frameCount = simFrameCount + 1;

  const work = mkdtempSync(path.join(tmpdir(), "eyedially-"));
  const framesDir = path.join(work, "frames");
  const simFramesDir = path.join(work, "sim-frames");
  mkdirSync(framesDir, { recursive: true });
  mkdirSync(simFramesDir, { recursive: true });

  // Random seeking in compressed video is extremely expensive. Decode the
  // simulation once, sequentially, so Chromium only loads still images.
  onProgress?.({ stage: "prepare", detail: `Preparing simulation frames at ${captureFps}fps…` });
  await runCommand(FFMPEG, [
    "-y", "-stream_loop", "-1", "-i", simPath,
    "-t", (duration + 1 / captureFps).toFixed(3), "-vf", `fps=${captureFps}`,
    "-frames:v", String(simFrameCount), "-q:v", "3",
    path.join(simFramesDir, "sim_%06d.jpg"),
  ], { timeoutMs: Math.max(60_000, duration * 60_000) });

  writeFileSync(
    path.join(work, "render-config.json"),
    JSON.stringify({ simPath, simFramesDir, audioPath, code, duration, width, height, fps: captureFps, simFrameCount, frameCount })
  );

  onProgress?.({ stage: "capture", detail: `Capturing frames at ${captureFps}fps…`, current: 0, total: frameCount });
  await runCommand("node", [RENDER, path.join(work, "render-config.json"), framesDir], {
    timeoutMs: Math.max(10 * 60 * 1000, duration * 60 * 1000),
    onLine: (line) => {
      const match = line.match(/^captured frame (\d+)\/(\d+)$/);
      if (match) onProgress?.({ stage: "capture", detail: `Capturing frames: ${match[1]}/${match[2]}`, current: Number(match[1]), total: Number(match[2]) });
    },
  });

  const out = outputPath || path.join(work, "eyedially-output.mp4");
  mkdirSync(path.dirname(out), { recursive: true });

  onProgress?.({ stage: "encode", detail: "Encoding video…" });
  await runCommand(FFMPEG, [
    "-y",
    "-framerate", String(captureFps),
    "-i", path.join(framesDir, "frame_%06d.jpg"),
    "-i", audioPath,
    "-vf", `scale=${width}:${height}`,
    "-c:v", "libx264",
    "-pix_fmt", "yuv420p",
    "-r", String(fps),
    "-c:a", "aac",
    "-b:a", "192k",
    "-t", duration.toFixed(6),
    "-movflags", "+faststart",
    out,
  ], { timeoutMs: Math.max(10 * 60 * 1000, duration * 3 * 60 * 1000) });

  return out;
}
