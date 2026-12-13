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

import { sandboxPrices, authorizePrice } from "../server/shippop";
import { demoUser } from "../src/demo";
test("Sandbox prices: authorized branch, minimal payload, exact Dev origin, no false rates", async () => {
  const s = seed(),
    branch = s.branches[0].code;
  authorizePrice(s, demoUser, branch);
  assert.throws(() => authorizePrice(s, demoUser, "OTHER"));
  assert.throws(() => authorizePrice(s, "other", branch));
  const from = {
    name: "PRIVATE",
    postcode: "10400",
    district: "ถนนพญาไท",
    state: "ราชเทวี",
    province: "กรุงเทพมหานคร",
  };
  const query = {
    branch,
    from,
    to: from,
    weight: 1.2,
    width: 12,
    length: 22,
    height: 10,
    cod: 300,
  };
  const result = await sandboxPrices(query, "fixture", async (url, options) => {
    assert.equal(url, "https://mkpservice.shippop.dev/pricelist/");
    assert.equal(options?.redirect, "error");
    const payload = String(options?.body);
    assert.ok(!payload.includes("PRIVATE"));
    assert.equal(JSON.parse(payload).data[0].parcel.weight, 1200);
    return Response.json({
      status: true,
      data: [
        {
          FLE: {
            available: true,
            courier_code: "FLE",
            price: "40",
            price_cod: 9,
            price_cod_vat: 0.63,
          },
          SPX: { available: false, courier_code: "SPX", price: 0 },
          EMST: { available: true, courier_code: "EMST", price: "bad" },
          JNTP: { available: true, courier_code: "JNTP", price: 5 },
        },
      ],
    });
  });
  assert.deepEqual(result, [
    {
      carrier: "Flash Express",
      code: "FLE",
      shipping: 4000,
      codFee: 963,
      cost: 4963,
    },
  ]);
  await assert.rejects(sandboxPrices(query, ""));
  await assert.rejects(
    sandboxPrices(query, "fixture", async () =>
      Response.json({ status: false }),
    ),
  );
});
test("response projection removes branches and old audit when membership is absent", () => {
  const s = seed();
  s.audit.push({
    id: "event",
    branch: s.branches[0].code,
    user: demoUser,
    kind: "sale",
    at: new Date().toISOString(),
  });
  const view = project(s, "outsider");
  assert.equal(
    view.branches.length + view.grants.length + view.audit.length,
    0,
  );
});
