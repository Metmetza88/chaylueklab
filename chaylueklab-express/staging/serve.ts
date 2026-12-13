// Loopback-only integration harness for the actual shop build, Auth and Vercel handler.
import { createServer, type IncomingMessage } from "node:http";
import { readFileSync, readdirSync } from "node:fs";
import shop from "../api/shop.ts";

const assets = new Map<string, Buffer>();
for (const f of readdirSync("dist-local", {
  recursive: true,
  encoding: "utf8",
})) {
  if (/\.(js|html|css|woff2|png|webmanifest)$/.test(f))
    assets.set("/" + f, readFileSync("dist-local/" + f));
}
const types: Record<string, string> = {
  js: "text/javascript",
  html: "text/html",
  css: "text/css",
  woff2: "font/woff2",
  png: "image/png",
  webmanifest: "application/manifest+json",
};
async function body(req: IncomingMessage) {
  let text = "";
  req.setEncoding("utf8");
  for await (const chunk of req) {
    text += chunk.toString();
    if (text.length > 24000) throw Error("Too large");
  }
  return text;
}
createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    const path = req.url ?? "/";
    if (
      req.headers.host !== "127.0.0.1:4194" ||
      (req.headers.origin && req.headers.origin !== "http://127.0.0.1:4194")
    ) {
      res.writeHead(403).end();
      return;
    }
    if (path === "/api/shop") {
      const parsed =
        req.method === "POST" ? JSON.parse(await body(req)) : undefined;
      await shop(Object.assign(req, { body: parsed }), res);
      return;
    }
    if (/^\/auth\/v1\/(token|logout|signup|user)(\?.*)?$/.test(path)) {
      const response = await fetch("http://127.0.0.1:54121" + path.slice(8), {
        method: req.method,
        headers: {
          authorization: req.headers.authorization ?? "",
          "Content-Type": "application/json",
        },
        body: req.method === "POST" ? await body(req) : undefined,
        redirect: "error",
      });
      res
        .writeHead(response.status, { "Content-Type": "application/json" })
        .end(await response.text());
      return;
    }
    const file = path === "/" ? "/index.html" : path;
    if (!assets.has(file)) {
      res.writeHead(404).end();
      return;
    }
    res
      .writeHead(200, { "Content-Type": types[file.split(".").pop()!] })
      .end(assets.get(file));
  } catch {
    res.writeHead(400).end();
  }
}).listen(4194, "127.0.0.1", () =>
  console.log("Local staging http://127.0.0.1:4194"),
);
