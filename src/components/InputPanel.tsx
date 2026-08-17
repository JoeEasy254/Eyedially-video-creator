import Editor from "@monaco-editor/react";
import { PRESETS, type Preset } from "../lib/presets";
import { pickFile, pickSave } from "../lib/tauri";

export interface GenerateInput {
  sim_path: string;
  audio_path: string;
  code: string;
  width: number;
  height: number;
  fps: number;
  output_path: string | null;
}

interface Props {
  input: GenerateInput;
  presetId: string;
  onPresetChange: (preset: Preset, id: string) => void;
  onChange: (patch: Partial<GenerateInput>) => void;
}

const SAMPLE_CODE = `function fibonacci(n: number): number {
  if (n < 2) return n;
  return fibonacci(n - 1) + fibonacci(n - 2);
}

// Walk from the first line to the final bracket,
// in exact lockstep with the narration.
for (let i = 0; i <= 10; i++) {
  console.log(\`fib(\${i}) = \${fibonacci(i)}\`);
}
`;

export default function InputPanel({ input, presetId, onPresetChange, onChange }: Props) {
  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-4">
      <div>
        <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-400">
          Target platform / size
        </label>
        <select
          className="w-full rounded-md border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 outline-none focus:border-sky-500"
          value={presetId}
          onChange={(e) => {
            const preset = PRESETS.find((p) => p.id === e.target.value);
            if (preset) onPresetChange(preset, preset.id);
          }}
        >
          {PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label} · {p.fps}fps
            </option>
          ))}
        </select>
      </div>

      <FileField
        label="Simulation video (.mp4)"
        value={input.sim_path}
        placeholder="Select the simulation clip…"
        extensions={["mp4", "mov", "webm"]}
        onPick={(v) => onChange({ sim_path: v })}
      />

      <FileField
        label="Narration audio (.mp3 / .wav)"
        value={input.audio_path}
        placeholder="Select the voiceover…"
        extensions={["mp3", "wav", "m4a", "ogg"]}
        onPick={(v) => onChange({ audio_path: v })}
      />

      <div className="flex min-h-0 flex-1 flex-col">
        <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-400">
          Source code (auto-scrolled)
        </label>
        <div className="min-h-0 flex-1 overflow-hidden rounded-md border border-slate-700">
          <Editor
            height="100%"
            defaultLanguage="typescript"
            defaultValue={input.code || SAMPLE_CODE}
            theme="vs-dark"
            onChange={(v) => onChange({ code: v ?? "" })}
            options={{
              fontSize: 18,
              fontFamily: "JetBrains Mono, ui-monospace, monospace",
              minimap: { enabled: false },
              lineNumbers: "on",
              scrollBeyondLastLine: false,
              renderLineHighlight: "none",
              glyphMargin: false,
              scrollbar: { vertical: "hidden", horizontal: "hidden" },
              readOnly: false,
              automaticLayout: true,
            }}
          />
        </div>
      </div>

      <FileField
        label="Output file (.mp4)"
        value={input.output_path ?? ""}
        placeholder="Default: temp/eyedially-output.mp4"
        save
        extensions={["mp4"]}
        onPick={(v) => onChange({ output_path: v })}
      />
    </div>
  );
}

function FileField({
  label,
  value,
  placeholder,
  extensions,
  save,
  onPick,
}: {
  label: string;
  value: string;
  placeholder: string;
  extensions: string[];
  save?: boolean;
  onPick: (v: string) => void;
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-400">
        {label}
      </label>
      <div className="flex gap-2">
        <input
          readOnly
          value={value}
          placeholder={placeholder}
          className="min-w-0 flex-1 rounded-md border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-200 placeholder:text-slate-500 outline-none"
        />
        <button
          type="button"
          onClick={async () => {
            const picked = save
              ? await pickSave()
              : await pickFile(extensions);
            if (picked) onPick(picked);
          }}
          className="shrink-0 rounded-md border border-slate-600 bg-slate-700 px-3 py-2 text-sm font-medium text-slate-100 hover:bg-slate-600"
        >
          Browse
        </button>
      </div>
    </div>
  );
}
