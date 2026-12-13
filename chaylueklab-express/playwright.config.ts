import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
export default defineConfig({
  testMatch: "**/*.spec.ts",
  timeout: 30000,
  expect: { timeout: 4000 },
  use: {
    baseURL: "http://127.0.0.1:4174",
    launchOptions: existsSync("/usr/bin/chromium")
      ? { executablePath: "/usr/bin/chromium" }
      : {},
  },
  webServer: [
    {
      command:
        "npx vite preview --host 127.0.0.1 --port 4174 --strictPort --bypass-lock",
      url: "http://127.0.0.1:4174",
    },
    {
      command: "npx vite --host 127.0.0.1 --port 4175 --strictPort --bypass-lock",
      url: "http://127.0.0.1:4175",
      env: {
        VITE_MODE: "shop",
        VITE_SUPABASE_URL: "https://auth.invalid",
        VITE_SUPABASE_PUBLISHABLE_KEY: "fixture-only",
      },
    },
  ],
});
