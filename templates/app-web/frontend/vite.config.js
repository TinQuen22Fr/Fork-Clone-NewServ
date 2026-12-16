import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Port de l'API : la preview expose le port du frontend dans
// FORGE_PREVIEW_PORT et place le backend 100 ports plus loin.
// API_PORT reste prioritaire pour un lancement manuel.
const previewPort = Number(process.env.FORGE_PREVIEW_PORT || process.env.PORT);
const apiPort =
  Number(process.env.API_PORT) ||
  (Number.isFinite(previewPort) && previewPort > 0 ? previewPort + 100 : 8000 + 100);

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: "0.0.0.0",
    proxy: {
      "/api": {
        target: `http://127.0.0.1:${apiPort}`,
        changeOrigin: true,
      },
    },
  },
});
