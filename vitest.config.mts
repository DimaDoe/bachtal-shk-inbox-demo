import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
    // Die Datenbanktests teilen sich bachtal_test. Parallel würden sie sich zurücksetzen.
    fileParallelism: false,
    include: [
      "src/**/*.test.ts",
      "src/**/*.test.tsx",
      "supabase/tests/**/*.test.ts",
    ],
  },
});