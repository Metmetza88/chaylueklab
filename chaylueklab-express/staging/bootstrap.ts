import postgres from "postgres";
import { randomUUID } from "node:crypto";
import { run } from "../server/store.ts";

async function identity(email: string, password: string | undefined) {
  if (!password) throw Error("Missing local identity");
  for (const path of ["token?grant_type=password", "signup"]) {
    const res = await fetch("http://127.0.0.1:54121/" + path, {
      method: "POST",
      redirect: "error",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) continue;
    const auth = await res.json();
    if (auth.access_token && auth.user?.id) return String(auth.user.id);
  }
  throw Error("Local sign-in failed");
}
const admin = await identity("admin@express.test", process.env.ADMIN_PASS);
const owner = await identity("owner@express.test", process.env.OWNER_PASS);
const sql = postgres({
  host: "127.0.0.1",
  port: 54120,
  database: "postgres",
  user: "postgres",
  password: process.env.PG_ADMIN,
  ssl: "verify-full",
  max: 1,
});
try {
  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(7100351)`;
    if ((await tx`select 1 from express.members where code='*'`).length) return;
    await tx`insert into express.members values(${admin},'*','Super Admin')`;
    const save = (command: unknown) =>
      run(
        async (query, args = []) => Array.from(await tx.unsafe(query, args)),
        admin,
        { branch: "STK-01", key: randomUUID(), command },
      );
    for (const code of ["STK-01", "STK-02"])
      await save({
        kind: "branch",
        code,
        name: "สาขาทดสอบ " + code,
        plan: "Pro",
        until: "2099-01-01",
        contract: "",
        equipment: "",
        setup: 0,
      });
    await save({ kind: "grant", user: owner, role: "Owner" });
  });
} finally {
  await sql.end();
}
