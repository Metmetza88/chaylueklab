import { mkdirSync, copyFileSync, existsSync } from "node:fs";
import { build as bundle } from "esbuild";
import { build } from "vite";
if (existsSync("dist-store/private") || existsSync("store/kit/private"))
  throw Error("Build in a clean source directory, away from store secrets.");
Object.assign(process.env, {
  VITE_MODE: "shop",
  VITE_STORE_INSTALL: "1",
  VITE_SUPABASE_URL: "http://127.0.0.1:4290",
  VITE_SUPABASE_PUBLISHABLE_KEY: "store-local",
});
mkdirSync("dist-store/app", { recursive: true });
for (const name of [
  "Start.cmd",
  "Stop.cmd",
  "Backup.cmd",
  "Check-backup.cmd",
  "configure.cjs",
  "archive.cjs",
  "init.sh",
  "compose.yml",
  "backup.sh",
  "dump.sh",
  "restore-check.sh",
  "start.sh",
  "START-HERE-TH.txt",
]) {
  copyFileSync("store/kit/" + name, "dist-store/" + name);
}
copyFileSync("db/001.sql", "dist-store/schema.sql");
await build({ build: { outDir: "dist-store/app/public", emptyOutDir: true } });
await bundle({
  entryPoints: ["store/serve.ts"],
  platform: "node",
  target: "node24",
  bundle: true,
  format: "cjs",
  outfile: "dist-store/app/server.cjs",
});
// The Node container runs as non-root, even when built under umask 077.
const { chmodSync, readdirSync, statSync } = await import("node:fs");
for (const name of [
  "app",
  "schema.sql",
  "init.sh",
  "dump.sh",
  "restore-check.sh",
  ...readdirSync("dist-store/app", { recursive: true }).map((p) => "app/" + p),
]) {
  const path = "dist-store/" + name;
  chmodSync(path, statSync(path).isDirectory() ? 0o755 : 0o644);
}
