import { chromium } from "playwright";

const URL = "http://localhost:1420/";
const SAMPLE = "/tmp/eyedially-test/sample.mp4";

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
page.on("console", (m) => {
  if (m.type() === "error") console.error("PAGE ERROR:", m.text());
});

await page.goto(URL, { waitUntil: "networkidle" });

// Find the first "Browse" button (simulation video).
const browseButtons = page.locator("button", { hasText: "Browse" });
const count = await browseButtons.count();
console.error(`found ${count} Browse buttons`);

// Intercept the native file chooser triggered by the fallback picker.
page.on("filechooser", async (chooser) => {
  console.error("filechooser intercepted -> setting sample file");
  await chooser.setFiles(SAMPLE);
});

await browseButtons.first().click();

// The readonly text input next to the first Browse should now hold the chosen file.
const simInput = page.locator("input[readonly]").first();
await simInput.waitFor({ state: "attached" });
await page.waitForTimeout(500);
const value = await simInput.inputValue();
console.error("sim field value:", value.slice(0, 60));

// Preview video should have a src set from the chosen file.
const videoSrc = await page.locator("video").first().getAttribute("src");
console.error("preview video src:", String(videoSrc).slice(0, 60));

const ok =
  value.startsWith("blob:") && !!videoSrc && videoSrc.startsWith("blob:");
console.error(ok ? "PASS: Browse works (file picked + preview updated)" : "FAIL");

await browser.close();
process.exit(ok ? 0 : 1);
