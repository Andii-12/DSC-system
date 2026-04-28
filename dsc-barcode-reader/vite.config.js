import { defineConfig } from "vite";

// During local dev, avoid CORS by proxying /api to the backend.
// Override with: set DSC_BACKEND=http://localhost:3000
const backend = (process.env.DSC_BACKEND || "http://localhost:3000").replace(/\/+$/, "");

export default defineConfig({
  server: {
    proxy: {
      "/api": {
        target: backend,
        changeOrigin: true,
        secure: false,
      },
    },
  },
  preview: {
    proxy: {
      "/api": {
        target: backend,
        changeOrigin: true,
        secure: false,
      },
    },
  },
});

