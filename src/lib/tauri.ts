import type { GenerateInput } from "../components/InputPanel";

/** True when running inside a real Tauri webview. */
function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

// In non-Tauri contexts the file picker only yields blob URLs, so we cache the
// underlying File objects to upload them to the dev backend during generation.
const fileCache = new Map<string, File>();

export async function generateVideo(
  input: GenerateInput,
  onProgress?: (progress: { stage: string; detail: string; url?: string }) => void
): Promise<string> {
  if (isTauri()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<string>("generate_video", { input });
  }

  // Browser / dev preview: upload the picked files to the local backend.
  const simFile = fileCache.get(input.sim_path);
  const audioFile = fileCache.get(input.audio_path);
  if (!simFile || !audioFile) {
    throw new Error(
      "Please use the Browse buttons to select the simulation and audio files."
    );
  }
  const fd = new FormData();
  fd.append("sim", simFile);
  fd.append("audio", audioFile);
  fd.append("code", input.code);
  fd.append("width", String(input.width));
  fd.append("height", String(input.height));
  fd.append("fps", String(input.fps));

  const resp = await fetch("/api/generate", { method: "POST", body: fd });
  if (!resp.ok) {
    throw new Error(await resp.text());
  }
  if (!resp.body) throw new Error("Generation server returned no progress stream");
  const reader = resp.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    const events = buffer.split("\n\n");
    buffer = events.pop() || "";
    for (const event of events) {
      const line = event.split("\n").find((v) => v.startsWith("data: "));
      if (!line) continue;
      const progress = JSON.parse(line.slice(6));
      onProgress?.(progress);
      if (progress.stage === "error") throw new Error(progress.detail);
      if (progress.stage === "done") {
        const file = await fetch(progress.url);
        if (!file.ok) throw new Error(await file.text());
        return URL.createObjectURL(await file.blob());
      }
    }
  }
  throw new Error("Generation ended before producing an output file");
}

/** Open a file picker. Uses Tauri's dialog when available, else a native <input>. */
export async function pickFile(extensions: string[]): Promise<string | null> {
  if (isTauri()) {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const result = await open({
      multiple: false,
      filters: [{ name: "Media", extensions }],
    });
    if (Array.isArray(result)) return result[0] ?? null;
    return result ?? null;
  }
  return pickViaInput(extensions);
}

/** Open a save picker. Uses Tauri's dialog when available, else falls back to null. */
export async function pickSave(): Promise<string | null> {
  if (isTauri()) {
    const { save } = await import("@tauri-apps/plugin-dialog");
    return save({ filters: [{ name: "MP4 video", extensions: ["mp4"] }] });
  }
  return null;
}

export async function openOutput(target: string): Promise<void> {
  if (target.startsWith("blob:")) {
    const a = document.createElement("a");
    a.href = target;
    a.download = "eyedially-output.mp4";
    a.click();
    return;
  }
  if (isTauri()) {
    const { open } = await import("@tauri-apps/plugin-shell");
    await open(target);
  }
}

/** Resolve a local file path to a webview-loadable URL. */
export async function toAssetUrl(path: string): Promise<string> {
  if (!path) return "";
  if (path.startsWith("blob:")) return path;
  if (isTauri()) {
    const { convertFileSrc } = await import("@tauri-apps/api/core");
    return convertFileSrc(path);
  }
  return path;
}

/** Fallback picker for non-Tauri contexts (dev preview in a browser). */
function pickViaInput(extensions: string[]): Promise<string | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = extensions.map((e) => "." + e).join(",");
    input.onchange = () => {
      const file = input.files?.[0];
      if (file) {
        const url = URL.createObjectURL(file);
        fileCache.set(url, file);
        resolve(url);
      } else {
        resolve(null);
      }
    };
    input.oncancel = () => resolve(null);
    input.click();
  });
}
