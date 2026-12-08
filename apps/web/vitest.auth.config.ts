import { defineConfig } from "vitest/config";
export default defineConfig({ test: { include: ["test/**/*.emu.ts"], env: { NEXT_PUBLIC_USE_EMULATORS: "true" }, fileParallelism: false } });
