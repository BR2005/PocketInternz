import { resolve } from "path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
export default defineConfig({
  resolve: {
    alias: {
      "@pocket/shared": resolve(
        __dirname,
        "../../packages/shared/src/index.ts",
      ),
      "@": resolve(__dirname, "src"),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ["react", "react-dom", "react-router-dom"],
          forms: ["zod", "react-hook-form"],
          motion: ["framer-motion"],
        },
      },
    },
  },
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: { "/api": process.env.VITE_PROXY_TARGET || "http://127.0.0.1:3000" },
  },
});
