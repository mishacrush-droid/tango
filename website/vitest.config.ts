import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    exclude: ["tests/e2e/**", "node_modules/**"],
    testTimeout: 30000,
  },
  resolve: {
    alias: {
      "@tango/config": path.resolve(__dirname, "packages/config/src/index.ts"),
      "@tango/domain": path.resolve(__dirname, "packages/domain/src/index.ts"),
      "@tango/db": path.resolve(__dirname, "packages/db/src/index.ts"),
      "@tango/ledger": path.resolve(__dirname, "packages/ledger/src/index.ts"),
      "@tango/payments": path.resolve(__dirname, "packages/payments/src/index.ts"),
      "@tango/ai": path.resolve(__dirname, "packages/ai/src/index.ts"),
      "@tango/notifications": path.resolve(
        __dirname,
        "packages/notifications/src/index.ts"
      ),
      "@tango/storage": path.resolve(__dirname, "packages/storage/src/index.ts"),
      "@tango/ui": path.resolve(__dirname, "packages/ui/src/index.tsx"),
      "@tango/testing": path.resolve(__dirname, "packages/testing/src/index.ts"),
    },
  },
});
