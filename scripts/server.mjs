// Standalone API server for the browser/dev preview. Mounts the same
// generation pipeline (engine.mjs) used by the Tauri desktop app.
// Vite proxies /api -> this server (see vite.config.ts).
import express from "express";
import multer from "multer";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { runGenerate } from "./engine.mjs";

const PORT = Number(process.env.PORT || 8787);
const app = express();
const results = new Map();
const upload = multer({
  dest: os.tmpdir(),
  limits: { fileSize: 1024 * 1024 * 1024 },
});

app.use(
  "/api/generate",
  upload.any(),
  async (req, res) => {
    try {
      const f = req.body || {};
      const files = req.files || [];
      const sim = files.find((x) => x.fieldname === "sim")?.path;
      const audio = files.find((x) => x.fieldname === "audio")?.path;
      if (!sim || !audio) {
        res.status(400).send("sim and audio files are required");
        return;
      }
      const out = path.join(os.tmpdir(), `eyedially-out-${Date.now()}.mp4`);
      res.status(200);
      res.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
      res.flushHeaders();
      const send = (data) => res.write(`data: ${JSON.stringify(data)}\n\n`);
      const result = await runGenerate({
        simPath: sim,
        audioPath: audio,
        code: f.code ?? "",
        width: parseInt(f.width, 10) || 1280,
        height: parseInt(f.height, 10) || 720,
        fps: parseInt(f.fps, 10) || 60,
        outputPath: out,
        onProgress: send,
      });
      const id = crypto.randomUUID();
      results.set(id, result);
      setTimeout(() => results.delete(id), 10 * 60 * 1000);
      send({ stage: "done", detail: "Generation complete.", url: `/api/result/${id}` });
      res.end();
    } catch (e) {
      if (res.headersSent) {
        res.write(`data: ${JSON.stringify({ stage: "error", detail: String(e?.message || e) })}\n\n`);
        res.end();
      } else {
        res.status(500).send(String(e?.stack || e));
      }
    }
  }
);

app.get("/api/result/:id", (req, res) => {
  const file = results.get(req.params.id);
  if (!file) return res.status(404).send("Generation result expired or not found");
  results.delete(req.params.id);
  res.download(file);
});

app.listen(PORT, () => {
  console.log(`Eyedially API listening on http://localhost:${PORT}`);
});
