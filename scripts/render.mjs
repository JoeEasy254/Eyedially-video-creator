import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

const [configPath, framesDir] = process.argv.slice(2);
if (!configPath || !framesDir) {
  console.error("usage: node render.mjs <render-config.json> <framesDir>");
  process.exit(2);
}

const cfg = JSON.parse(readFileSync(configPath, "utf8"));
const fps = cfg.fps || 60;
const duration = cfg.duration || 0;
const totalFrames = Math.max(1, cfg.frameCount || Math.ceil(duration * fps));

const pad = (n) => String(n).padStart(6, "0");

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({
  viewport: { width: cfg.width, height: cfg.height },
  deviceScaleFactor: 1,
});

await page.addInitScript(
  ({ root, cfg }) => {
    window.__ROOT__ = root;
    window.__CONFIG__ = cfg;
  },
  { root, cfg }
);

await page.goto("file://" + path.join(root, "src", "render", "render.html"));
await page.waitForFunction(() => window.__isReady && window.__isReady(), null, {
  timeout: 60000,
});

for (let i = 0; i < totalFrames; i++) {
  const t = i / fps;
  const progress = totalFrames > 1 ? i / (totalFrames - 1) : 1;
  await page.evaluate(({ tt, progress }) => window.__setFrame(tt, progress), { tt: t, progress });
  await page.screenshot({
      path: path.join(framesDir, `frame_${pad(i)}.jpg`),
      type: "jpeg",
      quality: 82,
    });
  if (i % 30 === 0) {
    console.error(`captured frame ${i}/${totalFrames}`);
  }
}

await browser.close();
console.error("capture complete");
