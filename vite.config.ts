import { defineConfig } from "vite";

const previewHosts = [".e2b.app"];

export default defineConfig({
  base: "/moba1v1/",
  server: { host: "0.0.0.0", allowedHosts: previewHosts },
  preview: { host: "0.0.0.0", allowedHosts: previewHosts },
  build: { target: "es2022" }
});
