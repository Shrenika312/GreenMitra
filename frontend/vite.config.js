import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const configDir = dirname(fileURLToPath(import.meta.url));
  const backendEnv = loadEnv(mode, resolve(configDir, "../backend"), ["PORT"]);
  const backendPort = backendEnv.PORT || "5000";
  const backendTarget = process.env.VITE_BACKEND_URL || `http://localhost:${backendPort}`;

  return {
    server: {
      host: "127.0.0.1",
      port: 5173,
      proxy: {
        "/api": {
          target: backendTarget,
          changeOrigin: true,
        },
        "/uploads": {
          target: backendTarget,
          changeOrigin: true,
        },
      },
    },
  };
});
