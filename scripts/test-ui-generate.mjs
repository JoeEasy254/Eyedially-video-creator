import { chromium } from "playwright";

const URL = "http://localhost:1420/";
const SAMPLE = "/tmp/eyedially-test/sample.mp4";
const OUT = "/tmp/eyedially-test/ui-generated.mp4";

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
page.on("console", (m) => {
  if (m.type() === "error") console.error("PAGE ERROR:", m.text());
});

await page.goto(URL, { waitUntil: "networkidle" });

// Use a smaller preset to keep the test fast.
await page.selectOption("select", "twitter");
console.error("selected Twitter 1280x720 preset");

// Every native file picker gets the sample clip.
page.on("filechooser", async (chooser) => {
  await chooser.setFiles(SAMPLE);
});

const browse = page.locator("button", { hasText: "Browse" });
await browse.nth(0).click(); // simulation
await browse.nth(1).click(); // audio
console.error("picked sim + audio");

// Kick off generation.
const genBtn = page.locator("button", { hasText: "Generate Video" });
await genBtn.click();
console.error("clicked Generate — running capture + encode (this takes a few minutes)...");

// Wait for completion (the "Open Output" button appears when done).
const openBtn = page.locator("button", { hasText: "Open Output" });
await openBtn.waitFor({ timeout: 540000 });
console.error("generation finished — capturing result download");

const [download] = await Promise.all([
  page.waitForEvent("download"),
  openBtn.click(),
]);
console.error("download started, filename:", download.suggestedFilename());
const dlPath = "/tmp/eyedially-test/ui-generated.mp4";
await download.saveAs(dlPath);
console.error("saved to:", dlPath);

await browser.close();

// Verify it's a valid mp4 with video+audio.
import { spawn } from "node:child_process";
import { statSync } from "node:fs";
const size = statSync(dlPath).size;
const ff = spawn(
  "/home/joseph-muchene/Music/eyedially/src-tauri/binaries/ffprobe-x86_64-unknown-linux-gnu",
  ["-v", "error", "-show_entries", "stream=codec_type,width,height", "-of", "default=noprint_wrappers=1", dlPath],
  { stdio: ["ignore", "pipe", "pipe"] }
);
let out = "";
ff.stdout.on("data", (d) => (out += d));
ff.on("close", () => {
  console.error("file size:", size, "bytes");
  console.error("ffprobe:\n" + out.trim());
  const ok = size > 1000 && /codec_type=video/.test(out) && /codec_type=audio/.test(out);
  console.error(ok ? "PASS: Generate produced a valid MP4 with video+audio" : "FAIL");
  process.exit(ok ? 0 : 1);
});
