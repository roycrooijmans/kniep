import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  root: "src/client",
  // Relative, not absolute -- this app is also served from a sub-path when
  // opened through Home Assistant's Ingress panel (a different path prefix
  // per install), and an absolute "/assets/..." reference would resolve
  // against the HA root instead of the add-on, breaking the page.
  base: "./",
  build: {
    outDir: "../../dist/client",
    emptyOutDir: true,
  },
  server: {
    proxy: {
      "/api": "http://localhost:8099",
    },
  },
});
