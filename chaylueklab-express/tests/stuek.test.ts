import { test } from "node:test";
import assert from "node:assert/strict";
import { demoUser, seed } from "../src/demo.ts";
import { apply } from "../src/domain.ts";
import { bestByCarrier, testParcels } from "../src/stuek.ts";
import { authorizePrice, quoteView, sandboxPrices } from "../server/shippop.ts";
import { verifyCoverage } from "../server/check-shippop.ts";
import { project } from "../server/store.ts";
import { localPriceAccess } from "../store/quotes.ts";

const service = (courier_code: string, price: string, available = true) => ({
  courier_code,
  price,
  available,
});
const response = () =>
  Response.json({
    status: true,
    data: [
      {
        JNTP: service("JNTP", "22.50"),
        JNTD: service("JNTD", "22.49"),
        FLE: service("FLE", "0"),
        FLEDS: service("FLEDS", "23.75"),
        EMST: service("EMST", "18", false),
        OTHER: service("OTHER", "1"),
      },
    ],
  });
test("Stuek matrix uses 9 distinct price-only queries, capped and not logging wholesale rates", async () => {
  const cases = new Set<string>();
  let calls = 0;
  const lines = await verifyCoverage("mock-credential", async (url, opts) => {
    calls++;
    assert.equal(String(url), "https://mkpservice.shippop.dev/pricelist/");
    assert.equal(opts?.redirect, "error");
    const { data } = JSON.parse(String(opts?.body));
    assert.deepEqual(Object.keys(data), ["0"]);
    const p = data[0];
    assert.equal(p.from.postcode, "31150");
    assert.equal(p.from.district, "สตึก");
    assert.equal(p.cod_amount, 0);
    assert.deepEqual(
      [p.parcel.width, p.parcel.length, p.parcel.height],
      [15, 20, 10],
    );
    cases.add(p.to.postcode + "/" + p.parcel.weight);
    return response();
  });
  assert.equal(calls, 9);
  assert.deepEqual(
    cases,
    new Set(
      ["10400", "50000", "90110"].flatMap((z) =>
        [500, 1000, 3000].map((w) => z + "/" + w),
      ),
    ),
  );
  assert.equal(lines.length, 9);
  for (const l of lines)
    assert.match(
      l,
      /^31150 -> \d{5} (0\.5|1|3)kg J&T=JNTD Flash=FLEDS EMS=N\/A$/,
    );
});
test("stop at first API error, never retry or fabricate a price", async () => {
  let calls = 0;
  const send = async () => {
    calls++;
    return new Response("", { status: 429 });
  };
  await assert.rejects(verifyCoverage("  ", send));
  assert.equal(calls, 0);
  await assert.rejects(verifyCoverage("fixture", send));
  assert.equal(calls, 1);
  assert.deepEqual(
    bestByCarrier([], () => 0),
    [undefined, undefined, undefined],
  );
});
test("single total is built in satang including COD and VAT, no raw components for partners", async () => {
  const raw = await sandboxPrices(
    { ...testParcels[0], branch: "STK-01", cod: 300 },
    "fixture",
    async () =>
      Response.json({
        status: true,
        data: [
          {
            FLE: {
              ...service("FLE", "18.92"),
              price_cod: "3",
              price_cod_vat: "0.21",
            },
          },
        ],
      }),
  );
  assert.equal(raw[0].cost, 2213);
  assert.deepEqual(quoteView(raw, 325, false), [
    { code: "FLE", carrier: "Flash Express", sell: 2538 },
  ]);
  assert.deepEqual(quoteView(raw, 325, true), [{ ...raw[0], sell: 2538 }]);
  assert.equal(quoteView(raw, undefined, true)[0].sell, null);
  for (const value of [undefined, 0, -1, 1.5, NaN, Infinity, 100000001])
    assert.throws(() => quoteView(raw, value, false));
});
test("admin controls branch spread, no partner can infer it from job history or change it", () => {
  const start = seed(),
    branch = "STK-01";
  const command = (amount: number | null) => ({
    key: crypto.randomUUID(),
    branch,
    command: { kind: "sandboxMarkup" as const, amount },
  });
  for (const bad of [0, -1, 1.5, 100000001])
    assert.throws(() => apply(start, command(bad), demoUser));
  const state = apply(start, command(325), demoUser);
  const b = state.branches[0];
  assert.equal(b.sandboxMarkup, 325);
  b.sandboxJobs = [
    {
      stage: "booked",
      code: "EMST",
      cost: 4000,
      id: crypto.randomUUID(),
      at: "2026-10-10",
      cod: 0,
    },
  ];
  for (const role of ["Owner", "Manager", "Staff", "Accountant"] as const) {
    state.grants.push({ role, user: role, branch });
    assert.throws(() => apply(state, command(1), role));
    const view = project(state, role);
    assert.ok(!("sandboxMarkup" in view.branches[0]));
    assert.ok(!("sandboxJobs" in view.branches[0]));
    if (role === "Accountant")
      assert.throws(() => authorizePrice(state, role, branch));
    else assert.equal(authorizePrice(state, role, branch).admin, false);
    assert.throws(() => authorizePrice(state, role, "STK-99"));
  }
  assert.equal(project(state, demoUser).branches[0].sandboxJobs![0].cost, 4000);
  assert.equal(
    apply(state, command(null), demoUser).branches[0].sandboxMarkup,
    undefined,
  );
  assert.deepEqual(b.sales, start.branches[0].sales);
});
test("local prices are disabled without a dev key, never enable writes or any other branch", () => {
  for (const bad of ["", "production-key", "dvbad", "a\nb"])
    assert.equal(localPriceAccess(() => bad).SHIPPOP_SANDBOX_BRANCHES, "");
  assert.equal(
    localPriceAccess(() => {
      throw new Error();
    }).SHIPPOP_SANDBOX_API_KEY,
    "",
  );
  const cfg = localPriceAccess(() => "dv" + "mock".repeat(10) + "\r\n");
  assert.equal(cfg.SHIPPOP_ALLOW_SANDBOX_WRITES, "0");
  assert.equal(cfg.SHIPPOP_SANDBOX_BRANCHES, "STK-01");
  assert.equal(cfg.SHIPPOP_SANDBOX_EMAIL, "");
});
