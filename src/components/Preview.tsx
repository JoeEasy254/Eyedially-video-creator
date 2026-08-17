import { useEffect, useRef, useState } from "react";
import Editor from "@monaco-editor/react";
import type * as MonacoEditor from "monaco-editor";
import { toAssetUrl } from "../lib/tauri";

interface Props {
  width: number;
  height: number;
  simPath: string;
  audioPath: string;
  code: string;
}

const MAX_W = 460;
const MAX_H = 520;

export default function Preview({ width, height, simPath, audioPath, code }: Props) {
  const scale = Math.min(MAX_W / width, MAX_H / height, 1);
  const [videoSrc, setVideoSrc] = useState<string>("");
  const [audioSrc, setAudioSrc] = useState<string>("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const editorRef = useRef<MonacoEditor.editor.IStandaloneCodeEditor | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (simPath) {
      toAssetUrl(simPath).then((u) => {
        if (!cancelled) setVideoSrc(u);
      });
    } else {
      setVideoSrc("");
    }
    return () => {
      cancelled = true;
    };
  }, [simPath]);

  useEffect(() => {
    let cancelled = false;
    if (audioPath) {
      toAssetUrl(audioPath).then((u) => {
        if (!cancelled) setAudioSrc(u);
      });
    } else {
      setAudioSrc("");
    }
    return () => {
      cancelled = true;
    };
  }, [audioPath]);

  const scrollToProgress = (progress: number) => {
    const editor = editorRef.current;
    if (!editor) return;
    const maxScroll = Math.max(0, editor.getScrollHeight() - editor.getLayoutInfo().height);
    editor.setScrollTop(Math.min(1, Math.max(0, progress)) * maxScroll);
  };

  const syncScroll = () => {
    const audio = audioRef.current;
    const video = videoRef.current;
    const duration = audio?.duration || video?.duration || 0;
    const currentTime = audio?.currentTime || video?.currentTime || 0;
    scrollToProgress(duration > 0 ? currentTime / duration : 0);
  };

  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-4">
      <div
        className="overflow-hidden rounded-lg border border-slate-700 bg-slate-900 shadow-lg"
        style={{
          width: width * scale,
          height: height * scale,
           display: "flex",
           flexDirection: "column",
        }}
      >
        {/* Top pane: simulation */}
        <div
          className="flex items-center justify-center bg-[#0F172A]"
            style={{ height: height * 0.65 * scale }}
        >
          {videoSrc ? (
            <video
              ref={videoRef}
              src={videoSrc}
              className="h-full w-full object-contain"
              muted
              autoPlay
              playsInline
              controls
              onPlay={() => audioRef.current?.play().catch(() => {})}
              onPause={() => audioRef.current?.pause()}
              onTimeUpdate={syncScroll}
              onEnded={() => {
                audioRef.current?.pause();
                scrollToProgress(1);
              }}
            />
          ) : (
            <span className="px-2 text-center text-xs text-slate-500">
              Simulation preview
            </span>
          )}
        </div>

        {/* Bottom pane: code */}
          <div
             style={{ height: height * 0.35 * scale }}
            className="overflow-hidden"
          >
          <Editor
            height="100%"
            defaultLanguage="typescript"
            value={code}
            onMount={(editor) => {
              editorRef.current = editor;
              requestAnimationFrame(syncScroll);
            }}
            theme="vs-dark"
            options={{
              fontSize: 18,
              fontFamily: "JetBrains Mono, ui-monospace, monospace",
              minimap: { enabled: false },
              lineNumbers: "off",
              lineDecorationsWidth: 6,
              folding: false,
              scrollBeyondLastLine: false,
              renderLineHighlight: "none",
              glyphMargin: false,
              scrollbar: { vertical: "hidden", horizontal: "hidden" },
              stickyScroll: { enabled: false },
              wordWrap: "on",
              readOnly: true,
              domReadOnly: true,
            }}
          />
        </div>
      </div>
      {audioSrc && (
        <audio
          ref={audioRef}
          src={audioSrc}
          preload="auto"
          className="hidden"
          onTimeUpdate={syncScroll}
          onEnded={() => scrollToProgress(1)}
        />
      )}
      <div className="text-xs text-slate-500">
        {width} × {height} · 65/35 split (top simulation / bottom code)
      </div>
    </div>
  );
}
