import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const brand = JSON.parse(fs.readFileSync(path.join(root, "contracts", "brand.json"), "utf-8")) as { name: string; tagline: string };

// Pack files live in IndexedDB; the service worker only precaches the app shell (JS, CSS, fonts, icons).
export default defineConfig({
  base: "./",
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      strategies: "injectManifest",
      srcDir: "src",
      filename: "sw.ts",
      registerType: "prompt",
      injectRegister: false,
      manifest: {
        name: brand.name,
        short_name: brand.name,
        description: brand.tagline,
        start_url: "./",
        scope: "./",
        display: "standalone",
        background_color: "#f8fafd",
        theme_color: "#0b57d0",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "icon.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" },
        ],
      },
      injectManifest: { globPatterns: ["**/*.{js,css,html,woff2,svg,png,webmanifest}"], maximumFileSizeToCacheInBytes: 3_000_000 },
    }),
  ],
  resolve: { alias: { "@": path.resolve(here, "src"), "@brand": path.join(root, "contracts", "brand.json"), "@design": path.join(root, "design") } },
  server: { fs: { allow: [root] } },
  // One JS file: a learner who goes offline right after the first load must never hit a missing lazy chunk.
  build: { target: "es2020", sourcemap: false, rollupOptions: { output: { inlineDynamicImports: true } } },
});
