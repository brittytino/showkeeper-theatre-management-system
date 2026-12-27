import { defineConfig } from "vite";
import path from "path";

// The public landing page: a static site, deployed from this repo (see vercel.json).
export default defineConfig({
  root: path.resolve(__dirname, "landing"),
  base: "./",
  css: { postcss: { plugins: [] } },
  server: { host: true, port: 5174, fs: { allow: [__dirname] } },
  build: { outDir: path.resolve(__dirname, "dist-landing"), emptyOutDir: true, chunkSizeWarningLimit: 900 },
});
