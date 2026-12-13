import { test } from "node:test";
import assert from "node:assert/strict";
import type { IncomingMessage, ServerResponse } from "node:http";
import shop from "../api/shop.ts";
import { project } from "../server/store";
import { seed } from "../src/demo";
test("API disabled without explicit server switch and refuses missing JWT", async () => {
  const r = { setHeader: () => {}, end: () => {} } as unknown as ServerResponse;
  const req = { method: "GET", headers: {} } as IncomingMessage;
  process.env.SHOP_ENABLED = "false";
  await shop(req, r);
  assert.equal(r.statusCode, 503);
  Object.assign(process.env, {
    DATABASE_URL: "unused",
    SHOP_ENABLED: "true",
    SUPABASE_URL: "unused",
    SUPABASE_PUBLISHABLE_KEY: "unused",
  });
  await shop(req, r);
  assert.equal(r.statusCode, 401);
});
test("accountant response minimizes personal data", () => {
  const s = seed();
  s.grants.push({
    branch: s.branches[0].code,
    user: "accountant",
    role: "Accountant",
  });
  const view = project(s, "accountant");
  assert.ok(!JSON.stringify(view).includes('0000000000"'));
  assert.equal(view.branches[0].sales[0].parcel?.phone, "");
});
