import { defineConfig } from "vite";

// Must match PORT in backend/.env (defaults to the backend's fallback 5000).
// Override with VITE_BACKEND_URL if you run the backend on a different port.
const backendTarget = process.env.VITE_BACKEND_URL || "http://localhost:5000";

export default defineConfig({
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
      "/socket.io": {
        target: backendTarget,
        changeOrigin: true,
        ws: true,
      },
    },
  },
});
