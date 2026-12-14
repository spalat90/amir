import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: { "server-only": new URL("./tests/server-only-stub.ts", import.meta.url).pathname },
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["src/**/*.test.ts", "src/**/*.test.tsx", "tests/**/*.test.ts"],
          exclude: ["**/*.integration.test.ts"],
          environment: "node",
        },
      },
      {
        extends: true,
        test: {
          name: "integration",
          include: ["src/**/*.integration.test.ts", "tests/**/*.integration.test.ts"],
          environment: "node",
          setupFiles: ["tests/integration-setup.ts"],
          globalSetup: ["tests/global-setup.ts"],
          // One shared test database: files run one after another.
          fileParallelism: false,
        },
      },
    ],
  },
});
