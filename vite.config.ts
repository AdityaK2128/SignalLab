import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// On GitHub Pages the site is served from /<repo-name>/, so assets must be
// requested under that sub-path. Locally (dev) we keep "/". Override the repo
// name via the BASE_PATH env var if you rename the repository.
const repoName = process.env.BASE_PATH ?? "/SignalLab/";

export default defineConfig(({ command }) => ({
  base: command === "build" ? repoName : "/",
  plugins: [react()],
  server: {
    port: 5180,
    open: true,
  },
}));
