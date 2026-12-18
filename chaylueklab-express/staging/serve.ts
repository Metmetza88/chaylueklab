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
// No request path, query or host is interpolated into an outbound URL.
function authTarget(req: IncomingMessage) {
  switch (req.method + " " + req.url) {
    case "POST /auth/v1/token?grant_type=password":
      return "http://127.0.0.1:54121/token?grant_type=password";
    case "POST /auth/v1/token?grant_type=refresh_token":
      return "http://127.0.0.1:54121/token?grant_type=refresh_token";
    case "POST /auth/v1/signup":
      return "http://127.0.0.1:54121/signup";
    case "POST /auth/v1/logout?scope=local":
      return "http://127.0.0.1:54121/logout?scope=local";
    case "GET /auth/v1/user":
      return "http://127.0.0.1:54121/user";
  }
}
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
    const target = authTarget(req);
    if (target) {
      const response = await fetch(target, {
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
