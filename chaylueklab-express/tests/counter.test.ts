import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { register, type Database, type Statement } from "../server/counter.ts";
import { day, summary, type Command, type Store } from "../src/domain.ts";
import { walletBalance, walletDay } from "../src/wallet.ts";

function setup(t: import("node:test").TestContext) {
  const sqlite = new DatabaseSync(":memory:");
  t.after(() => sqlite.close());
  sqlite.exec(
    readFileSync(
      new URL("../counter/drizzle/0000_counter.sql", import.meta.url),
      "utf8",
    ),
  );
  class Sql implements Statement {
    args: (string | number)[] = [];
    constructor(readonly sql: string) {}
    bind(...args: (string | number)[]) {
      this.args = args;
      return this;
    }
    async all<T>() {
      return { results: sqlite.prepare(this.sql).all(...this.args) as T[] };
    }
  }
  const db: Database = {
    prepare: (sql) => new Sql(sql),
    async batch(stmts) {
      sqlite.exec("BEGIN");
      try {
        for (const s of stmts) {
          assert.ok(s instanceof Sql);
          sqlite.prepare(s.sql).run(...s.args);
        }
        sqlite.exec("COMMIT");
        return [];
      } catch (e) {
        sqlite.exec("ROLLBACK");
        throw e;
      }
    },
  };
  const call = (
    body?: unknown,
    user = "example",
    site = "same-origin",
    query = "",
  ) =>
    register(
      new Request("https://counter.invalid/api/register" + query, {
        method: body ? "POST" : "GET",
        headers: {
          "content-type": "application/json",
          "x-express": "counter-v1",
          "oai-authenticated-user-id": user,
          "sec-fetch-site": site,
        },
        body: body ? JSON.stringify(body) : undefined,
      }),
      db,
    );
  const get = async (user?: string) => {
    const result = await call(undefined, user);
    assert.equal(result.status, 200);
    return (await result.json()) as { version: number; state: Store };
  };
  const input = async (command: Command, branch = "STK-01") => {
    const { state, version } = await get();
    return {
      version,
      key: crypto.randomUUID(),
      branch,
      revision: state.branches.find((b) => b.code === branch)?.revision ?? 0,
      command,
    };
  };
  const save = async (c: Command, branch?: string) => {
    const body = await input(c, branch);
    const r = await call(body);
    assert.equal(r.status, 200, r.ok ? "" : await r.text());
    return body;
  };
  return { sqlite, call, get, input, save };
}
const rate = {
  carrier: "J&T Express" as const,
  maxGrams: 3000,
  cost: 2000,
  sell: 2300,
};
const sale: Command = {
  kind: "sale",
  tender: 4000,
  packing: 0,
  discount: 0,
  items: [],
  parcel: {
    sender: "ผู้ส่งทดสอบ",
    receiver: "ผู้รับทดสอบ",
    senderPhone: "0000000000",
    phone: "0000000000",
    senderAddress: "1 ต.สตึก อ.สตึก จ.บุรีรัมย์ 31150",
    address: "2 ต.วัดเกต อ.เมืองเชียงใหม่ จ.เชียงใหม่ 50000",
    fee: 3500,
    cost: 2000,
    cod: 0,
    tracking: "",
    carrier: rate.carrier,
    weight: 1,
    width: 15,
    length: 20,
    height: 10,
  },
};
test("counter requires platform identity and same origin, starts empty, rejects trial and unsupported operations", async (t) => {
  const { get, call, input } = setup(t);
  assert.equal((await call(undefined, "")).status, 401);
  assert.equal((await call(undefined, "example", "cross-site")).status, 403);
  const { state, version } = await get();
  assert.equal(version, 0);
  assert.equal(state.branches[0].sales.length, 0);
  assert.equal(walletBalance(state.branches[0]), 0);
  assert.equal(
    (
      await call(
        await input({
          kind: "walletTopup",
          reference: "TEST-1",
          amount: 100,
          initialRates: [rate],
        }),
      )
    ).status,
    403,
  );
  assert.equal(
    (await call(await input({ kind: "plan", plan: "private", price: 1 })))
      .status,
    403,
  );
  assert.equal((await call(await input(sale))).status, 409);
});
test("counter reload, cash, idempotent retry, concurrent writes and account isolation", async (t) => {
  const { call, get, input, save } = setup(t);
  await save({ kind: "open", amount: 500 });
  const a = await input(sale),
    b = await input(sale);
  const rs = await Promise.all([call(a), call(b)]);
  assert.deepEqual(rs.map((x) => x.status).sort(), [200, 412]);
  const receipt = rs[0].ok ? a : b;
  assert.equal((await call(receipt)).status, 200);
  assert.equal(
    (await call({ ...receipt, command: { ...sale, tender: 5000 } })).status,
    409,
  );
  assert.equal(
    (await call(undefined, "example", "same-origin", "?after=2")).status,
    204,
  );
  const shop = (await get()).state.branches[0];
  assert.equal(shop.sales.length, 1);
  assert.equal(summary(shop, day()).profit, 1500);
  assert.equal((await get("different")).state.branches[0].sales.length, 0);
  await save({ kind: "close", amount: 4000 });
  assert.equal((await get()).state.branches[0].shifts[0].expected, 4000);
});
test("counter saves branches, enforces member credit, records profit and refunds only once", async (t) => {
  const { call, get, input, save } = setup(t);
  await save({
    kind: "branch",
    code: "STK-02",
    name: "สาขาทดสอบ",
    plan: "SOFTWARE",
    until: "9999-12-31",
    contract: "",
    equipment: "",
    setup: 0,
  });
  await save({ kind: "open", amount: 0 });
  await save({ kind: "walletRate", rate });
  await save({ kind: "walletMode", enabled: true });
  const c = {
    ...sale,
    creditCharge: 2300,
    parcel: { ...sale.parcel!, cost: 2300 },
  };
  assert.equal((await call(await input(c))).status, 409);
  const topup = {
    kind: "walletTopup" as const,
    amount: 10000,
    reference: "TEST-100",
  };
  await save(topup);
  assert.equal((await call(await input(topup, "STK-02"))).status, 409);
  const record = await save(c);
  assert.equal((await call(record)).status, 200);
  const { branches } = (await get()).state;
  assert.equal(walletBalance(branches[0]), 7700);
  assert.equal(walletBalance(branches[1]), 0);
  assert.equal(walletDay(branches, day()).profit, 300);
  assert.equal(summary(branches[0], day()).profit, 1200);
  const cancel = { kind: "void" as const, id: record.key, reason: "ทดสอบ" };
  await save(cancel);
  assert.equal((await call(await input(cancel))).status, 409);
  const after = (await get()).state.branches;
  assert.equal(walletBalance(after[0]), 10000);
  assert.equal(walletDay(after, day()).profit, 0);
});
test("counter rollback preserves the previous state and permits a safe retry", async (t) => {
  const { sqlite, get, call, save, input } = setup(t);
  await save({ kind: "open", amount: 0 });
  const order = await input(sale);
  sqlite.exec(
    "CREATE TRIGGER fail BEFORE INSERT ON express_snapshot BEGIN SELECT RAISE(ABORT, 'test'); END;",
  );
  assert.equal((await call(order)).status, 503);
  assert.equal((await get()).state.branches[0].sales.length, 0);
  sqlite.exec("DROP TRIGGER fail");
  assert.equal((await call(order)).status, 200);
  assert.equal((await get()).state.branches[0].sales.length, 1);
});
