import type { IncomingMessage, ServerResponse } from "node:http";
import postgres from "postgres";
import { createClient } from "@supabase/supabase-js";
import { run, throttle, project, type Query } from "../server/store.ts";
import {
  priceQuery,
  authorizePrice,
  sandboxPrices,
} from "../server/shippop.ts";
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
      ssl: "verify-full",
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
      "sandboxPrices" in req.body
    ) {
      const input = priceQuery.parse(req.body.sandboxPrices);
      const snapshot = await transaction((q) => run(q, user));
      authorizePrice(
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
        VERCEL_ENV === "production" ||
        !key?.trim() ||
        !SHIPPOP_SANDBOX_BRANCHES?.split(",")
          .map((x) => x.trim())
          .includes(input.branch)
      )
        return send(503);
      try {
        return send(200, await sandboxPrices(input, key));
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
    return send(200, project(state as import("../src/domain.ts").Store, user));
  } catch (e) {
    if (e instanceof Error && e.message === "Stale branch") return send(412);
    if (e instanceof ZodError) return send(400);
    if (e instanceof Error && e.message === "Access denied") return send(403);
    if (e instanceof Error && e.constructor === Error && !("code" in e))
      return send(409);
    return send(503);
  }
}
