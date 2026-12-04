import { defineConfig } from "vite";
import base from "../vite.config";
import { fileURLToPath } from "node:url";
export default defineConfig({
  ...base,
  resolve: {
    alias: [
      { find: "@/api", replacement: fileURLToPath(new URL("./browser/api.ts", import.meta.url)) },
      { find: "firebase/auth", replacement: fileURLToPath(new URL("./browser/auth.ts", import.meta.url)) },
      { find: "@", replacement: fileURLToPath(new URL("../src", import.meta.url)) },
    ],
  },
  plugins: [
    {
      name: "isolated-qa",
      enforce: "pre",
      resolveId(source) {
        if (source.endsWith('/services/user-service.js')) return fileURLToPath(new URL('./browser/api.ts', import.meta.url));
        if (source === "@/api")
          return fileURLToPath(new URL("./browser/api.ts", import.meta.url));
        if (source === "firebase/auth")
          return fileURLToPath(new URL("./browser/auth.ts", import.meta.url));
        if (
          source.endsWith("/storage-service.js") ||
          source === "./storage-service.js"
        )
          return fileURLToPath(
            new URL("./browser/preferences.ts", import.meta.url),
          );
      },
    },
    ...(base as any).plugins,
  ],
  server: { host: "127.0.0.1", port: 5174, strictPort: true },
});
