import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The generation backend runs as a separate Node server (scripts/server.mjs)
// and is proxied here so the browser/dev preview can render videos. In the
// Tauri desktop app the same pipeline runs inside the Rust command instead.
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: false,
    proxy: {
      "/api": "http://localhost:8787",
    },
    hmr: {
      protocol: "ws",
      host: "localhost",
      port: 1421,
    },
    watch: {
      ignored: ["**/src-tauri/**", "**/frames/**", "**/scripts/**"],
    },
  },
  envPrefix: ["VITE_", "TAURI_"],
  build: {
    target: "es2021",
    outDir: "dist",
    emptyOutDir: true,
  },
});
