import { defineConfig } from "vitest/config";
export default defineConfig({ test: { include: ["e2e/**/*.e2e.ts"], globalSetup: ["e2e/server.ts"], fileParallelism: false, testTimeout: 120_000, hookTimeout: 60_000 } });
