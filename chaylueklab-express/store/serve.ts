// Separate distribution for the store PC. Only loopback is published by Compose.
import { createServer, type IncomingMessage } from "node:http";
import {
  createHash,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import postgres from "postgres";
import { z } from "zod";
import { run, type Query } from "../server/store.ts";
import { day, ensure } from "../src/domain.ts";
import shop from "../api/shop.ts";
import { localPriceAccess } from "./quotes.ts";

const origin = "http://127.0.0.1:4290";
const secret = process.env.ACTIVATION;
if (
  secret?.length !== 64 ||
  !process.env.DATABASE_URL ||
  process.env.EXPRESS_LOCAL_SOCKET !== "1"
)
  throw Error("Incomplete store installation");
Object.assign(process.env, localPriceAccess());
const db = postgres(process.env.DATABASE_URL, {
  path: "/var/run/postgresql/.s.PGSQL.5432",
  max: 4,
  prepare: false,
});
const sha = (value: string) => createHash("sha256").update(value).digest();
const invite = z.object({
  branch: z.string().regex(/^[A-Z0-9][A-Z0-9-]{1,23}$/),
  role: z.enum(["Staff", "Manager", "Owner", "Accountant"]),
});
const credentials = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[a-f0-9]{32,64}$/),
  email: z.email().max(220),
  password: z
    .string()
    .min(12)
    .refine((x) => Buffer.byteLength(x) <= 72),
  until: z.iso.date().optional(),
  name: z.string().trim().min(1).max(160).optional(),
});
const roles = z.enum(["Staff", "Owner", "Accountant", "Manager"]);
const headers = { "Content-Type": "application/json" };
const call = (url: string, options: RequestInit = {}) =>
  fetch(url, {
    ...options,
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
async function issue(raw: unknown, authorization: string) {
  const { branch, role } = invite.parse(raw);
  const profile = await call("http://auth:9999/user", {
    headers: { authorization },
  });
  ensure(profile.ok);
  const actor = z.uuid().parse((await profile.json()).id);
  const token = randomBytes(16).toString("hex");
  await db.begin(async (tx) => {
    const q: Query = async (sql, args = []) =>
      Array.from(await tx.unsafe(sql, args));
    await tx`select pg_advisory_xact_lock(7100351)`;
    const state = await run(q, actor);
    ensure(
      state.grants.some((g) => g.role === "Super Admin" && g.user === actor) &&
        state.branches.some((b) => b.code === branch),
    );
    await tx`reset role`;
    await tx`insert into express.enrollment(digest,actor,code,role,expires) values(${sha(token).toString("hex")},${actor},${branch},${role},now()+interval '15 minutes')`;
  });
  return { token };
}
// Auth stays on the private network. A code authorizes creation, never a password reset.
async function enroll(raw: unknown) {
  const { code, email, password, name, until } = credentials.parse(raw);
  const first = timingSafeEqual(sha(code), sha(secret!));
  const digest = sha(code).toString("hex");
  await db.begin(async (tx) => {
    const q: Query = async (sql, args = []) =>
      Array.from(await tx.unsafe(sql, args));
    await tx`select pg_advisory_xact_lock(7100351)`;
    const [item] =
      await tx`select actor,code,role from express.enrollment where digest=${digest} and expires>now() and consumed is null for update`;
    if (first) {
      ensure(
        name &&
          until &&
          until >= day() &&
          !(await tx`select express.installed() as ready`)[0].ready,
      );
    } else {
      ensure(item);
      const state = await run(q, item.actor);
      ensure(
        state.grants.some(
          (g) => g.role === "Super Admin" && g.user === item.actor,
        ),
      );
      await tx`reset role`;
    }
    const payload = {
      method: "POST",
      headers,
      body: JSON.stringify({ email, password }),
    };
    let session = await call("http://auth:9999/signup", payload);
    // Require successful login if the identity exists (e.g. after an interrupted setup).
    let data = session.ok ? await session.json() : null;
    if (!data?.access_token) {
      session = await call(
        "http://auth:9999/token?grant_type=password",
        payload,
      );
      ensure(session.ok);
      data = await session.json();
    }
    ensure(
      data?.access_token &&
        data.user?.email?.toLowerCase() === email.toLowerCase(),
    );
    const uid = z.uuid().parse(data.user.id);
    if (first) {
      await tx`select express.first_admin(${uid})`;
      await run(q, uid, {
        branch: "STK-01",
        key: randomUUID(),
        command: {
          kind: "branch",
          code: "STK-01",
          name,
          plan: "SOFTWARE",
          until,
          contract: "",
          equipment: "",
          setup: 0,
        },
      });
    } else {
      const role = roles.parse(item.role);
      const current = await run(q, item.actor);
      ensure(
        !current.grants.some(
          (g) =>
            g.user === uid &&
            (g.branch === item.code || g.role === "Super Admin"),
        ),
      );
      await tx`reset role`;
      await tx`update express.enrollment set consumed=${uid} where digest=${digest}`;
      await run(q, item.actor, {
        branch: item.code,
        key: randomUUID(),
        command: { kind: "grant", role, user: uid },
      });
    }
  });
  return { ok: true };
}
function target(req: IncomingMessage) {
  switch (req.method + " " + req.url) {
    case "POST /auth/v1/token?grant_type=password":
      return "http://auth:9999/token?grant_type=password";
    case "POST /auth/v1/token?grant_type=refresh_token":
      return "http://auth:9999/token?grant_type=refresh_token";
    case "POST /auth/v1/logout?scope=local":
      return "http://auth:9999/logout?scope=local";
    case "GET /auth/v1/user":
      return "http://auth:9999/user";
  }
}
const mime: Record<string, string> = {
  js: "text/javascript",
  html: "text/html",
  css: "text/css",
  woff2: "font/woff2",
  png: "image/png",
  webmanifest: "application/manifest+json",
};
const assets = new Map<string, Buffer>();
for (const name of readdirSync("public", {
  recursive: true,
  encoding: "utf8",
})) {
  if (/\.(js|html|css|woff2|png|webmanifest)$/.test(name))
    assets.set("/" + name, readFileSync("public/" + name));
}
let windowStart = Date.now(),
  attempts = 0;
const server = createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; style-src 'self' 'unsafe-inline'",
  );
  const reply = (status: number, value: unknown = {}) => {
    res.writeHead(status, headers).end(JSON.stringify(value));
  };
  const path = req.url ?? "/";
  const post = req.method === "POST";
  try {
    if (
      req.headers.host !== "127.0.0.1:4290" ||
      (req.headers.origin && req.headers.origin !== origin)
    )
      return reply(403);
    if (
      post &&
      (req.headers.origin !== origin ||
        req.headers["content-type"]?.split(";")[0] !== "application/json")
    )
      return reply(403);
    if (req.method === "GET" && path === "/ready") {
      const status = await call("http://auth:9999/health");
      const [row] = await db`select express.installed() as installed`;
      return reply(status.ok ? 200 : 503, row);
    }
    if (
      post &&
      (path.includes("/token?grant_type=password") ||
        path.startsWith("/store/"))
    ) {
      if (Date.now() - windowStart > 60000) {
        windowStart = Date.now();
        attempts = 0;
      }
      if (++attempts > 30) return reply(429);
    }
    let body = "";
    if (post) {
      req.setEncoding("utf8");
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 24000) return reply(413);
      }
    }
    if (path === "/api/shop") {
      await shop(
        Object.assign(req, { body: post ? JSON.parse(body) : undefined }),
        res,
      );
      return;
    }
    if (post && path === "/store/enroll")
      return reply(200, await enroll(JSON.parse(body)));
    if (post && path === "/store/invite")
      return reply(
        200,
        await issue(JSON.parse(body), req.headers.authorization ?? ""),
      );
    const url = target(req);
    if (url) {
      const upstream = await call(url, {
        method: req.method,
        headers: { ...headers, authorization: req.headers.authorization ?? "" },
        body: post ? body : undefined,
      });
      res.writeHead(upstream.status, headers).end(await upstream.text());
      return;
    }
    const file = path === "/" ? "/index.html" : path;
    const bytes = assets.get(file);
    if (!bytes || req.method !== "GET") return reply(404);
    res
      .writeHead(200, { "Content-Type": mime[file.split(".").pop()!] })
      .end(bytes);
  } catch {
    if (!res.headersSent) reply(path === "/ready" ? 503 : 400);
  }
}).listen(4290, "0.0.0.0");

process.once("SIGTERM", () => {
  // Let in-flight transactions complete before Compose stops PostgreSQL.
  server.close(() => {
    void db.end({ timeout: 2 }).finally(() => process.exit(0));
  });
});
