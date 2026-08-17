# 🎬 Eyedially — Educational Video Generator & Code Scroll Engine

An offline-first, high-performance desktop application built with **Tauri v2**, **React**, **Monaco Editor**, and **Playwright**. It composites an educational simulation and synchronized source-code scroll into production-ready videos at the exact aspect ratio of your target social platform, using locally bundled **FFmpeg** sidecars. **$0 cloud cost** — everything runs on your machine.

---

## ✨ Features

* **Offline / $0 cloud cost:** local CPU rendering + bundled FFmpeg sidecars. No API keys, no uploads.
* **1:1 time-synced code scroll:** Monaco Editor auto-scrolls from line 1 to the final bracket in exact lockstep with the narration audio duration.
* **Dual-pane visual engine:** top pane = simulation video, bottom pane = dark-theme Monaco code viewport.
* **Audio-driven master clock:** narration length drives video trim, simulation loop, and scroll velocity.
* **Social-media presets:** one-click target sizes for YouTube, TikTok, Facebook, Instagram, and Twitter/X (landscape, square, and vertical Reels/Stories variants).

---

## 🛠️ Tech Stack

* **Shell / Desktop:** [Tauri v2](https://tauri.app/) (Rust sidecar architecture)
* **Frontend:** React, TypeScript, Tailwind CSS, Vite
* **Code Engine:** `@monaco-editor/react` (VS Code engine, read-only capture mode)
* **Frame Capture:** headless Chromium via [Playwright](https://playwright.dev/) (screenshots each frame at the target FPS)
* **Video Compositing:** bundled local `ffmpeg` / `ffprobe` binaries via Tauri sidecar API

---

## 📐 Layout & Dimensions

Target canvas is chosen by the selected **preset** (see below). Every preset uses a **50/50 vertical split** (top = simulation, bottom = code); only the overall `W × H` changes.

* **Top Pane (simulation):** `W × H/2`, background deep slate `#0F172A`, `<video object-fit:contain>`.
* **Bottom Pane (code):** `W × H/2`, Monaco `vs-dark` (`#1E293B`), fontSize 18, JetBrains Mono, line numbers on, minimap/scrollbars disabled.

---

## 🌐 Social-Media Presets

Selectable in the UI; each defines `{ width, height, fps }`. The split is always 50/50.

| Preset | Canvas | Panes |
|---|---|---|
| YouTube | 1920 × 1080 (16:9) | 1920×540 / 1920×540 |
| TikTok | 1080 × 1920 (9:16) | 1080×960 / 1080×960 |
| Facebook Feed | 1280 × 720 (16:9) | 1280×360 / 1280×360 |
| Facebook Reels/Stories | 1080 × 1920 (9:16) | 1080×960 / 1080×960 |
| Instagram Square | 1080 × 1080 (1:1) | 1080×540 / 1080×540 |
| Instagram Reels/Stories | 1080 × 1920 (9:16) | 1080×960 / 1080×960 |
| Twitter / X | 1280 × 720 (16:9) | 1280×360 / 1280×360 |

---

## 🧮 Scroll Synchronization Math

The duration `D` of the uploaded voiceover is the master clock. For any playback timestamp `t ∈ [0, D]`:

```
progress   = t / D
maxScroll  = editor.getScrollHeight() - editor.getLayoutInfo().height
scrollTop  = progress * maxScroll
```

The simulation video is **played in real time** (muted) and each captured frame waits until playback reaches `t` before the code editor is scrolled (looping the clip via `t % videoDuration` when `D` exceeds the clip length). The code editor is scrolled with `editor.setScrollTop(scrollTop)` so line 1 starts at `t=0` and the bottom of the code reaches the viewport end at `t=D`.

---

## 🔧 How It Works (Pipeline)

1. **Inputs:** simulation `.mp4`, narration `.mp3`/`.wav`, TypeScript source, and a target preset.
2. **Probe:** `ffprobe` sidecar reads the audio duration `D`.
3. **Config:** a `render-config.json` (`code`, `simPath`, `duration`, `width`, `height`, `fps`) is written to a temp dir.
4. **Capture:** a Rust command (desktop) or the dev API server (browser preview) spawns `node scripts/render.mjs`, which drives headless Chromium to load `src/render/render.html`, plays the video in real time + scrolls Monaco per frame, and screenshots `frame_%06d.png`.
5. **Encode:** the `ffmpeg` sidecar encodes the PNG sequence at the preset's `W×H`/`fps` and muxes the audio into the final `.mp4`.

In the **browser / `npm run dev` preview**, the same `runGenerate()` pipeline lives in `scripts/engine.mjs` and is served by `scripts/server.mjs` (Express, port `8787`). Vite proxies `/api` → `:8787`, so the Browse + Generate flow works without building the Tauri shell. The frontend (`src/lib/tauri.ts`) detects the environment and either calls the Tauri `generate_video` command or uploads the picked files to `/api/generate`.

---

## 🚀 Prerequisites

* **Node.js 18+** and **npm**
* **Rust** (stable) with `cargo`
* **Playwright Chromium**: `npx playwright install chromium` (also `npx playwright install --with-deps chromium` on a fresh Linux box for system libs)
* **FFmpeg/FFprobe** are bundled as Tauri sidecars in `src-tauri/binaries/` — no separate install needed.

### Linux system libraries for Tauri

Tauri v2 needs webview system packages to **build/run** the desktop shell:

```bash
sudo apt update
sudo apt install -y libwebkit2gtk-4.1-dev build-essential \
  curl wget file libxdo-dev libssl-dev \
  libayatana-appindicator3-dev librsvg2-dev
```

> The capture + encode engine (steps 2–5) runs independently of Tauri and was validated headlessly via `scripts/test-pipeline.mjs` on Linux without these libraries.

---

## 🖥️ Setup & Run

```bash
npm install
npx playwright install chromium

# Dev — runs the Vite app + a local generation API (no Tauri build needed):
npm run dev          # http://localhost:1420  (Generate works in the browser)

# Desktop dev (requires the Linux webview libs above to be installed):
npm run tauri dev

# Production desktop build:
npm run tauri build
```

To validate the engine without the Tauri shell:

```bash
node scripts/test-pipeline.mjs                 # YouTube 1280x720
W=1080 H=1920 node scripts/test-pipeline.mjs   # TikTok 1080x1920
```

To validate the full browser UI flow (Browse + Generate + download):

```bash
node scripts/test-ui-generate.mjs              # drives the dev server on :1420
```

Output lands at `/tmp/eyedially-test/out.mp4` (override with `OUT_PATH`).

---

## 📁 Project Structure

```
eyedially/
├── index.html, package.json, vite.config.ts, tailwind.config.js
├── src/
│   ├── main.tsx, App.tsx
│   ├── lib/{presets.ts, tauri.ts}
│   ├── components/{InputPanel, Preview, StatusBar}.tsx
│   └── render/render.html            # headless dual-pane capture page
├── scripts/{render.mjs, engine.mjs, server.mjs, test-pipeline.mjs, test-ui-generate.mjs}
└── src-tauri/
    ├── Cargo.toml, tauri.conf.json, build.rs
    ├── binaries/                      # ffmpeg + ffprobe sidecars (triple-suffixed)
    └── src/{main,lib,commands,capture,ffmpeg,utils}.rs
```

---

## ⚠️ Notes & Limitations

* **Node at runtime:** the capture step shells out to `node` (present on dev machines). For distribution you would bundle Chromium and call Playwright from Rust instead.
* **Performance:** capture throughput is gated by per-frame Playwright screenshots (roughly 5–10 fps at 720p on this box), so a 10s clip takes ~90s to capture. Encoding is fast. Bumping FPS or switching to an in-browser canvas capture would speed this up.
* **Bundling:** the `ffmpeg`/`ffprobe` binaries in `src-tauri/binaries/` are the host's dynamic builds — fine for local use; for cross-platform distribution, drop in static builds per target triple.
