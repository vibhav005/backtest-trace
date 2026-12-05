import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  publicDir: false,
  server: {
    fs: {
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem,key,p12,pfx,cer,der}",
        ".npmrc",
        ".yarnrc.yml",
        "**/.git/**",
        "**/data/imported/**",
        "**/data/private/**",
      ],
    },
    watch: {
      ignored: [
        "**/data/imported/**",
        "**/data/private/**",
        /(?:^|[\\/])data[\\/](?:imported|private)(?:[\\/]|$)/i,
      ],
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.{test,spec}.{ts,tsx}", "tests/**/*.{test,spec}.{ts,tsx}"],
    exclude: ["tests/**/*-browser.test.ts"],
    pool: "threads",
  },
});
