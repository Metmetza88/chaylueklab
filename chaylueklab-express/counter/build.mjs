import { build } from "esbuild";
import {
  readFileSync as read,
  mkdirSync,
  writeFileSync,
  copyFileSync,
} from "node:fs";
import { join } from "node:path";
const out = process.argv[2] || "dist-counter";
const assets = {};
const bundled = await build({
  entryPoints: ["src/counter.tsx"],
  bundle: true,
  target: "es2022",
  format: "esm",
  platform: "browser",
  loader: { ".woff2": "dataurl", ".txt": "text" },
  jsx: "automatic",
  charset: "utf8",
  minify: true,
  write: false,
  outdir: "public",
  define: {
    "import.meta.env.VITE_MODE": '"shop"',
    "import.meta.env.VITE_COUNTER": '"1"',
    "import.meta.env.VITE_STORE_INSTALL": '"0"',
    "process.env.NODE_ENV": '"production"',
  },
});
for (const item of bundled.outputFiles) {
  const css = item.path.endsWith(".css");
  assets[css ? "/app.css" : "/app.js"] = [
    css ? "text/css; charset=utf-8" : "text/javascript; charset=utf-8",
    item.text,
    false,
  ];
}
const index = read("index.html", "utf8")
  .replace("/src/main.tsx", "/app.js")
  .replace(
    "</head>",
    '<link rel="stylesheet" href="/app.css"><link rel="apple-touch-icon" href="/large.png"><meta name="apple-mobile-web-app-capable" content="yes"></head>',
  );
assets["/index.html"] = ["text/html; charset=utf-8", index, false];
for (const name of ["large.png", "icon.png", "manifest.webmanifest", "sw.js"]) {
  const png = name.endsWith(".png");
  assets["/" + name] = [
    png
      ? "image/png"
      : name.endsWith("js")
        ? "text/javascript"
        : "application/manifest+json",
    read("public/" + name, png ? "base64" : "utf8"),
    png,
  ];
}
if (
  !assets["/app.js"] ||
  !assets["/app.css"] ||
  /chaylueklab\.demo\.v1|mkpservice\.shippop|SHIPPOP_SANDBOX_API_KEY/.test(
    assets["/app.js"][1],
  )
)
  throw Error("Invalid client bundle");
mkdirSync(join(out, "worker"), { recursive: true });
mkdirSync(join(out, "drizzle"), { recursive: true });
const worker = await build({
  entryPoints: ["counter/worker.ts"],
  bundle: true,
  platform: "browser",
  target: "es2022",
  format: "esm",
  charset: "utf8",
  minify: true,
  write: false,
});
writeFileSync(
  join(out, "worker/index.js"),
  "const ASSETS=" + JSON.stringify(assets) + ";\n" + worker.outputFiles[0].text,
);
copyFileSync(
  "counter/drizzle/0000_counter.sql",
  join(out, "drizzle/0000_counter.sql"),
);
