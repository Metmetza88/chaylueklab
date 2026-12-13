// Read-only readiness check. Never seeds users, runs migrations or prints credentials.
import postgres from "postgres";
import { createClient } from "@supabase/supabase-js";
import { identify, type Query } from "./store.ts";

async function check() {
  const env = process.env;
  const url = env.SUPABASE_URL,
    key = env.SUPABASE_PUBLISHABLE_KEY,
    connection = env.DATABASE_URL;
  if (
    env.VERCEL_ENV === "production" ||
    env.VITE_MODE !== "shop" ||
    env.SHOP_ENABLED !== "true" ||
    !url ||
    !key ||
    !connection ||
    !env.STAGING_USER_JWT ||
    url !== env.VITE_SUPABASE_URL ||
    key !== env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)
  ) {
    throw Error("configuration");
  }
  const ref = new URL(url).hostname.split(".")[0];
  const target = new URL(connection);
  if (
    !(
      (target.hostname === "db." + ref + ".supabase.co" &&
        target.username === "express_api") ||
      (target.hostname.endsWith(".pooler.supabase.com") &&
        target.username === "express_api." + ref)
    ) ||
    target.search
  )
    throw Error("database target");
  const { data, error } = await createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  }).auth.getUser(env.STAGING_USER_JWT);
  if (error || !data.user || data.user.is_anonymous) throw Error("Auth");
  const actor = data.user.id;
  const db = postgres(connection, {
    ssl: "verify-full",
    prepare: false,
    max: 1,
    connect_timeout: 8,
  });
  try {
    await db.begin("read only", async (sql) => {
      const q: Query = async (query, args = []) =>
        Array.from(await sql.unsafe(query, args));
      const [role] = await q(
        "select current_user as name,rolsuper,rolbypassrls from pg_roles where rolname=current_user",
      );
      if (role.name !== "express_api" || role.rolsuper || role.rolbypassrls)
        throw Error("DB role");
      await identify(q, actor);
      const [schema] = await q(
        `select count(*)::int as n from pg_class where relnamespace='express'::regnamespace and relrowsecurity and relname in ('members','branches','catalog','requests','audit','rate')`,
      );
      if (schema.n !== 6) throw Error("RLS");
      const [access] = await q(
        "select exists(select 1 from express.branches) as visible",
      );
      if (!access.visible) throw Error("branch");
    });
    console.log(
      "PASS: staging Auth, runtime role, RLS flags and visible branch",
    );
  } finally {
    await db.end();
  }
}
check().catch((e) => {
  const reason = [
    "configuration",
    "database target",
    "Auth",
    "DB role",
    "RLS",
    "branch",
  ].includes(e.message)
    ? e.message
    : "service connectivity or schema";
  console.error("BLOCKED: " + reason);
  process.exitCode = 1;
});
