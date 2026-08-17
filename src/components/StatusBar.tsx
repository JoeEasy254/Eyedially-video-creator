import { openOutput } from "../lib/tauri";

interface Props {
  generating: boolean;
  status: string;
  outputPath: string | null;
  onGenerate: () => void;
}

export default function StatusBar({ generating, status, outputPath, onGenerate }: Props) {
  return (
    <div className="flex items-center gap-4 border-t border-slate-800 bg-slate-900 px-4 py-3">
      <button
        type="button"
        disabled={generating}
        onClick={onGenerate}
        className="shrink-0 rounded-md bg-sky-600 px-5 py-2 text-sm font-semibold text-white shadow hover:bg-sky-500 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
      >
        {generating ? "Rendering…" : "Generate Video"}
      </button>

      <div className="min-w-0 flex-1 truncate text-sm text-slate-300" title={status}>
        {status || "Ready."}
      </div>

      {outputPath && !generating && (
        <button
          type="button"
          onClick={() => openOutput(outputPath)}
          className="shrink-0 rounded-md border border-slate-600 bg-slate-800 px-3 py-2 text-sm font-medium text-slate-100 hover:bg-slate-700"
        >
          Open Output
        </button>
      )}
    </div>
  );
}
