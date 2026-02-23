import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/login": {
        target: "http://localhost:4000",
        changeOrigin: true
      },
      "/create/user": {
        target: "http://localhost:4000",
        changeOrigin: true
      },
      "/get/networth": {
        target: "http://localhost:4000",
        changeOrigin: true
      },
      "/add/source": {
        target: "http://localhost:4000",
        changeOrigin: true
      },
      "/get/sources": {
        target: "http://localhost:4000",
        changeOrigin: true
      },
      "/update/source": {
        target: "http://localhost:4000",
        changeOrigin: true
      },
      "/delete/source": {
        target: "http://localhost:4000",
        changeOrigin: true
      }
    }
  }
});
