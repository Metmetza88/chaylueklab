import { readFileSync } from "node:fs";
// Dedicated read-only mount on the owner's machine, outside the public app.
// No key in Compose, build artifacts, logs, request bodies from the UI or backups.
export function localPriceAccess(
  read = () => readFileSync("/run/express-quotes/sandbox.key", "utf8"),
) {
  let value = "";
  try {
    value = read().trim();
  } catch {
    /* pilot without a secret */
  }
  const key = /^dv[A-Za-z0-9_-]{16,250}$/.test(value) ? value : "";
  return {
    SHIPPOP_SANDBOX_API_KEY: key,
    SHIPPOP_SANDBOX_BRANCHES: key ? "STK-01" : "",
    SHIPPOP_ALLOW_SANDBOX_WRITES: "0",
    SHIPPOP_SANDBOX_EMAIL: "",
  };
}
