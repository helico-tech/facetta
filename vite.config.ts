import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { resolve } from "node:path";

// Fixed file names, so the backend can embed them in the executable.
export default defineConfig({
  root: "src/ui",
  plugins: [react(), tailwind()],
  resolve: { alias: { "@": resolve(import.meta.dirname, "src/ui") } },
  build: {
    outDir: "../../dist/ui",
    emptyOutDir: true,
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      output: { entryFileNames: "app.js", assetFileNames: "app[extname]", codeSplitting: false } as any,
    },
  },
});
