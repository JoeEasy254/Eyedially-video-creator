// Standalone validation harness for the Eyedially capture + encode engine.
import { runGenerate } from "./engine.mjs";

const SIM = process.env.SIM_PATH || "/tmp/eyedially-test/sample.mp4";
const AUDIO = process.env.AUDIO_PATH || SIM;
const OUT = process.env.OUT_PATH || "/tmp/eyedially-test/out.mp4";
const W = parseInt(process.env.W || "1280", 10);
const H = parseInt(process.env.H || "720", 10);
const FPS = parseInt(process.env.FPS || "60", 10);

const CODE = `function fibonacci(n: number): number {
  if (n < 2) return n;
  return fibonacci(n - 1) + fibonacci(n - 2);
}
for (let i = 0; i <= 10; i++) {
  console.log(\`fib(\${i}) = \${fibonacci(i)}\`);
}
`;

runGenerate({ simPath: SIM, audioPath: AUDIO, code: CODE, width: W, height: H, fps: FPS, outputPath: OUT })
  .then(() => console.error(`== done: ${OUT} ==`))
  .catch((e) => {
    console.error("PIPELINE FAILED:", e);
    process.exit(1);
  });
