import { useState } from "react";
import InputPanel, { type GenerateInput } from "./components/InputPanel";
import Preview from "./components/Preview";
import StatusBar from "./components/StatusBar";
import { DEFAULT_PRESET, getPreset } from "./lib/presets";
import { generateVideo } from "./lib/tauri";

export default function App() {
  const [presetId, setPresetId] = useState(DEFAULT_PRESET.id);
  const preset = getPreset(presetId);

  const [input, setInput] = useState<GenerateInput>({
    sim_path: "",
    audio_path: "",
    code: "",
    width: preset.width,
    height: preset.height,
    fps: preset.fps,
    output_path: null,
  });

  const [status, setStatus] = useState("Ready.");
  const [generating, setGenerating] = useState(false);
  const [outputPath, setOutputPath] = useState<string | null>(null);

  const patch = (p: Partial<GenerateInput>) => setInput((prev) => ({ ...prev, ...p }));

  const onPresetChange = (p: typeof preset, id: string) => {
    setPresetId(id);
    setInput((prev) => ({ ...prev, width: p.width, height: p.height, fps: p.fps }));
  };

  const onGenerate = async () => {
    setGenerating(true);
    setOutputPath(null);
      setStatus("Probing audio duration…");
      try {
        const out = await generateVideo({
        ...input,
        width: preset.width,
        height: preset.height,
          fps: preset.fps,
        }, (progress) => setStatus(progress.detail));
      setOutputPath(out);
      setStatus(`Done — saved to ${out}`);
    } catch (err) {
      setStatus(`Error: ${String(err)}`);
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-4 py-3">
        <div>
          <h1 className="text-lg font-bold text-slate-100">Eyedially</h1>
          <p className="text-xs text-slate-400">
            Educational video generator · synced code scroll + simulation
          </p>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside className="w-[44%] min-w-[360px] border-r border-slate-800 bg-slate-900">
          <InputPanel
            input={input}
            presetId={presetId}
            onPresetChange={onPresetChange}
            onChange={patch}
          />
        </aside>
        <main className="flex-1 bg-slate-950">
          <Preview
            width={preset.width}
            height={preset.height}
            simPath={input.sim_path}
            audioPath={input.audio_path}
            code={input.code}
          />
        </main>
      </div>

      <StatusBar
        generating={generating}
        status={status}
        outputPath={outputPath}
        onGenerate={onGenerate}
      />
    </div>
  );
}
