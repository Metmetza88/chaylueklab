import type { IncomingMessage, ServerResponse } from "node:http";
import postgres from "postgres";
import { createClient } from "@supabase/supabase-js";
import { run, throttle, project, type Query } from "../server/store.ts";
import {
  priceQuery,
  authorizePrice,
  canPublish,
  quoteView,
  sandboxPrices,
} from "../server/shippop.ts";
import { shipment, shipmentRequest } from "../server/shipments.ts";
import { roleOf } from "../src/domain.ts";
import { ZodError } from "zod";
let pool: ReturnType<typeof postgres> | undefined;
export default async function shop(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse,
) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Content-Type", "application/json");
  const send = (code: number, data: unknown = {}) => {
    res.statusCode = code;
    res.end(JSON.stringify(data));
  };
  const { DATABASE_URL, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SHOP_ENABLED } =
    process.env;
  if (
    SHOP_ENABLED !== "true" ||
    !DATABASE_URL ||
    !SUPABASE_URL ||
    !SUPABASE_PUBLISHABLE_KEY
  )
    return send(503);
  if (req.method !== "GET" && req.method !== "POST") return send(405);
  const token = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) return send(401);
  try {
    const { data, error } = await createClient(
      SUPABASE_URL,
      SUPABASE_PUBLISHABLE_KEY,
      { auth: { persistSession: false } },
    ).auth.getUser(token);
    if (error || !data.user || data.user.is_anonymous) return send(401);
    const user = data.user.id;
    pool ??= postgres(DATABASE_URL, {
      ...(process.env.EXPRESS_LOCAL_SOCKET === "1" && !process.env.VERCEL
        ? { path: "/var/run/postgresql/.s.PGSQL.5432" }
        : { ssl: "verify-full" as const }),
      prepare: false,
      max: 2,
      idle_timeout: 10,
    });
    const db = pool;
    const transaction = <T>(callback: (q: Query) => Promise<T>) =>
      db.begin(async (sql) =>
        callback(async (query, args = []) =>
          Array.from(await sql.unsafe(query, args)),
        ),
      );
    if (!(await transaction((q) => throttle(q, user)))) return send(429);
    if (
      req.method === "POST" &&
      (!req.body || JSON.stringify(req.body).length > 24000)
    )
      return send(400);
    if (
      req.method === "POST" &&
      req.body &&
      typeof req.body === "object" &&
      ("sandboxPrices" in req.body || "shipment" in req.body)
    ) {
      const input =
        "shipment" in req.body
          ? shipmentRequest.parse(req.body.shipment)
          : priceQuery.parse(req.body.sandboxPrices);
      const snapshot = await transaction((q) => run(q, user));
      const access = authorizePrice(
        snapshot as import("../src/domain.ts").Store,
        user,
        input.branch,
      );
      const {
        SHIPPOP_SANDBOX_API_KEY: key,
        SHIPPOP_SANDBOX_BRANCHES,
        VERCEL_ENV,
      } = process.env;
      if (
        ("action" in input && process.env.EXPRESS_LOCAL_SOCKET === "1") ||
        (!access.admin &&
          ("action" in input || !canPublish(access.branch.sandboxMarkup))) ||
        VERCEL_ENV === "production" ||
        !key?.trim() ||
        !SHIPPOP_SANDBOX_BRANCHES?.split(",")
          .map((x) => x.trim())
          .includes(input.branch)
      )
        return send(503);
      try {
        if ("action" in input) {
          const writes = process.env.SHIPPOP_ALLOW_SANDBOX_WRITES === "1";
          if (
            !["label", "track"].includes(input.action) &&
            (!writes || !process.env.SHIPPOP_SANDBOX_EMAIL)
          )
            return send(503);
          const result = await shipment(
            async (callback) =>
              (await transaction(callback)) as Awaited<
                ReturnType<typeof callback>
              >,
            user,
            input,
            { key, writes, email: process.env.SHIPPOP_SANDBOX_EMAIL },
          );
          if (Buffer.isBuffer(result)) {
            res.setHeader("Content-Type", "application/pdf");
            res.setHeader(
              "Content-Disposition",
              'attachment; filename="sandbox-100x150.pdf"',
            );
            res.statusCode = 200;
            res.end(result);
            return;
          }
          return send(200, result);
        }
        const rates = await sandboxPrices(input, key);
        return send(
          200,
          quoteView(rates, access.branch.sandboxMarkup, access.admin),
        );
      } catch {
        return send(502);
      }
    }
    if (
      req.method === "POST" &&
      !(typeof req.body === "object" && req.body && "revision" in req.body)
    )
      return send(428);
    const state = await transaction((q) =>
      run(q, user, req.method === "POST" ? req.body : undefined),
    );
    const view = project(state as import("../src/domain.ts").Store, user);
    const admin = view.grants.some(
      (g) => g.user === user && g.role === "Super Admin",
    );
    const env = process.env;
    const allowed = env.SHIPPOP_SANDBOX_BRANCHES?.split(",").map((x) =>
      x.trim(),
    );
    for (const b of view.branches) {
      if (
        (admin ||
          (["Owner", "Manager", "Staff"].includes(roleOf(view, b.code, user)) &&
            canPublish(
              state.branches.find((x) => x.code === b.code)?.sandboxMarkup,
            ))) &&
        env.VERCEL_ENV !== "production" &&
        env.SHIPPOP_SANDBOX_API_KEY?.trim() &&
        allowed?.includes(b.code)
      ) {
        b.sandboxAccess =
          admin &&
          env.SHIPPOP_ALLOW_SANDBOX_WRITES === "1" &&
          env.SHIPPOP_SANDBOX_EMAIL
            ? "write"
            : "price";
      }
    }
    return send(200, view);
  } catch (e) {
    if (e instanceof Error && e.message === "Stale branch") return send(412);
    if (e instanceof ZodError) return send(400);
    if (e instanceof Error && e.message === "Access denied") return send(403);
    if (e instanceof Error && e.constructor === Error && !("code" in e))
      return send(409);
    return send(503);
  }
}
