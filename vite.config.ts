import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { setup } from "./server/routes.ts";

export default defineConfig({
  server: {
    cors: false,
    fs: {
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem}",
        "**/.git/**",
        "**/.near/**",
        "**/server/**",
      ],
    },
  },
  // Lazy screens must not trigger a dependency reload that drops an open draft.
  optimizeDeps: {
    include: [
      "papaparse",
      "react-markdown",
      "remark-gfm",
      "remark-parse",
      "unified",
      "three",
      "three/addons/postprocessing/EffectComposer.js",
      "three/addons/postprocessing/RenderPass.js",
      "three/addons/postprocessing/UnrealBloomPass.js",
      "three/addons/postprocessing/OutputPass.js",
      "three/addons/postprocessing/ShaderPass.js",
      "three/addons/objects/Reflector.js",
    ],
  },
  plugins: [react(), { name: "local-workspace", configureServer: setup }],
});
