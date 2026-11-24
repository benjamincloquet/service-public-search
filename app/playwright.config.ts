import { defineConfig } from "@playwright/test";

const port = process.env.E2E_PORT ?? "3100";

export default defineConfig({
  testDir: "e2e",
  testMatch: "*.spec.ts",
  workers: 1,
  use: {
    baseURL: `http://localhost:${port}`,
    // The bundled browsers are not available on every macOS version.
    channel: "chrome",
  },
  webServer: {
    command: "tsx e2e/server.ts",
    // The server removes its database container on SIGTERM; the default is SIGKILL.
    gracefulShutdown: { signal: "SIGTERM", timeout: 30_000 },
    url: `http://localhost:${port}`,
    timeout: 180_000,
  },
});
