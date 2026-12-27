import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// The theatre app. The public landing page has its own config: vite.landing.config.ts
const api = "http://localhost:" + (process.env.PORT || 8080);
export default defineConfig({
  server: { host: true, port: 5173, proxy: { "/api": api, "/media": api } },
  plugins: [react()],
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  build: { chunkSizeWarningLimit: 900 },
});
