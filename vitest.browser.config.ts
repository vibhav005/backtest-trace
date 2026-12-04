import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*-browser.test.ts"],
    pool: "threads",
  },
});
