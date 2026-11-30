import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": import.meta.dirname } },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    globalSetup: ["tests/global-setup.ts"],
    env: { DATABASE_URL: "file:./prisma/test.db", STORAGE_DIR: "./.test-storage" },
    fileParallelism: false,
    testTimeout: 30000,
  },
});
