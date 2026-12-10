import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

// What: build and dev setup of the web UI.
// Why: the UI is a static app that talks to the core only via /api and /ws on its own origin
//      (the core rejects cross-origin requests). In development the Vite server proxies both to a core.
// How: SAMVADA_URL selects the core (default http://127.0.0.1:8000); `npm run build` writes dist/,
//      which the core (or any web server that proxies /api and /ws to the core) serves.
const core = process.env.SAMVADA_URL || "http://127.0.0.1:8000";
// changeOrigin stays false: the core compares Origin with Host, so the Host header must stay the dev server's.
const proxy = {
  "/api": { target: core, changeOrigin: false },
  "/ws": { target: core.replace(/^http/, "ws"), ws: true, changeOrigin: false },
};

export default defineConfig({
  plugins: [vue()],
  build: { outDir: "dist", emptyOutDir: true },
  server: { proxy },
  preview: { proxy },
});
