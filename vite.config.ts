import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { fileURLToPath } from "node:url";

export default defineConfig({
  base: "./",
  plugins: [
    {
      name: "firebase-service-compatibility",
      async resolveId(source, importer) {
        const sdk = source.match(
          /^https:\/\/www\.gstatic\.com\/firebasejs\/[\d.]+\/firebase-([\w-]+)\.js$/,
        );
        if (sdk)
          return this.resolve(`firebase/${sdk[1]}`, importer, {
            skipSelf: true,
          });
      },
    },
    react(),
    VitePWA({
      registerType: "prompt",
      injectRegister: false,
      includeAssets: ["assets/icons/*", "admin.html", "login.html"],
      manifest: {
        name: "Productos SXMY",
        short_name: "SXMY",
        lang: "es",
        description: "Ventas e inventario",
        start_url: "./index.html",
        scope: "./",
        display: "standalone",
        background_color: "#f4f5f7",
        theme_color: "#102f53",
        icons: [192, 512].map((size) => ({
          src: `assets/icons/icon-${size}.png`,
          sizes: `${size}x${size}`,
          type: "image/png",
          purpose: "any",
        })),
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,png,svg,webmanifest}"],
        maximumFileSizeToCacheInBytes: 4000000,
        navigateFallback: "index.html",
      },
      devOptions: { enabled: false },
    }),
  ],
  publicDir: "public",
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ["react", "react-dom", "react-router-dom"],
          ui: ["@mantine/core", "@mantine/hooks"],
          firebase: ["firebase/app", "firebase/auth", "firebase/firestore"],
        },
      },
    },
  },
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
});
