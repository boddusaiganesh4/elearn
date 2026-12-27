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
        id: "./",
        lang: "en",
        categories: ["education"],
        start_url: "./",
        scope: "./",
        display: "standalone",
        display_override: ["standalone", "minimal-ui"],
        orientation: "any",
        background_color: "#f1f4fc",
        theme_color: "#f1f4fc",
        shortcuts: [
          { name: "Today's review", short_name: "Review", url: "./#/review", icons: [{ src: "icon-192.png", sizes: "192x192", type: "image/png" }] },
          { name: "Progress", short_name: "Progress", url: "./#/progress", icons: [{ src: "icon-192.png", sizes: "192x192", type: "image/png" }] },
        ],
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
          { src: "icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
        ],
      },
      injectManifest: { globPatterns: ["**/*.{js,css,html,json,woff2,svg,png,webmanifest}"], maximumFileSizeToCacheInBytes: 3_000_000 },
    }),
  ],
  resolve: { alias: { "@": path.resolve(here, "src"), "@brand": path.join(root, "contracts", "brand.json"), "@design": path.join(root, "design") } },
  server: { fs: { allow: [root] } },
  // One JS file: a learner who goes offline right after the first load must never hit a missing lazy chunk.
  // terser: about 9 KB less to download than the default minifier.
  build: { target: "es2020", minify: "terser", sourcemap: false, rollupOptions: { output: { inlineDynamicImports: true } } },
});
