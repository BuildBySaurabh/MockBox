/// <reference types="vitest/config" />
import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const target = env.BACKEND_PROXY_TARGET || "http://localhost:8080";
  // Same-origin proxy: the browser sees every response header of a mock without CORS limits.
  // changeOrigin stays false so the backend's Host and Origin checks see the real values.
  const proxy = {
    "/api": { target, changeOrigin: false },
    "/mock/": { target, changeOrigin: false },
  };
  return {
    plugins: [react(), tailwindcss()],
    resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
    build: {
      rollupOptions: {
        output: {
          manualChunks: (id: string) =>
            /node_modules\/(react|react-dom|react-router|react-router-dom|scheduler)\//.test(id) ? "react" : undefined,
        },
      },
    },
    server: { port: 5173, strictPort: true, proxy },
    preview: { port: 5173, strictPort: true, proxy },
    test: { environment: "jsdom", setupFiles: "./src/test/setup.ts", restoreMocks: true },
  };
});
