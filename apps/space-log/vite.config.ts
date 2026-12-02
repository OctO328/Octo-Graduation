import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  base: "/Octo-Graduation/flow/",
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});