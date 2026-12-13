import assert from "node:assert/strict";
import { test } from "node:test";
import { createHmac } from "node:crypto";
import { verified } from "../server/line";
import {
  apply,
  summary,
  day,
  shiftCash,
  type Command,
  type Party,
} from "../src/domain";
import { seed, demoUser } from "../src/demo";
import { compare } from "../src/carriers";
import { rows } from "../src/io";
test("POS: integer money, stock, shift, discount, cost, COD, no duplicates", () => {
  let s = seed();
  const run = (command: Command) => {
    s = apply(
      s,
      { command, branch: "STK-01", key: crypto.randomUUID() },
      demoUser,
    );
  };
  const sale = {
    kind: "sale" as const,
    items: [{ sku: "BOX-A", qty: 2 }],
    packing: 500,
    tender: 5000,
    discount: 101,
  };
  assert.throws(() => run(sale));
  run({ kind: "open", amount: 10000 });
  const before = summary(s.branches[0], day());
  assert.throws(() => run({ ...sale, tender: 10 }));
  assert.throws(() => run({ ...sale, items: [...sale.items, ...sale.items] }));
  assert.throws(() => run({ ...sale, discount: -1 }));
  run(sale);
  const b = s.branches[0],
    after = summary(b, day());
  assert.equal(after.revenue - before.revenue, 2799);
  assert.equal(after.profit - before.profit, 1599);
  assert.equal(b.products[0].qty, 62);
  assert.equal(shiftCash(b, b.shifts[0].id), 12799);
  const parcel = {
    ...b.sales[1].parcel!,
    tracking: "DEMO-ONLY",
    fee: 0,
    cod: 50000,
  };
  run({ ...sale, parcel });
  assert.throws(() => run({ ...sale, parcel }));
  assert.equal(summary(s.branches[0], day()).cod - before.cod, 50000);
  const id = s.branches[0].sales[0].id;
  run({ kind: "parcel", action: "settle", id, reference: "test" });
  assert.throws(() =>
    run({ kind: "parcel", action: "settle", id, reference: "test" }),
  );
  run({ kind: "close", amount: 15598 });
  assert.equal(s.branches[0].shifts[0].expected, 15598);
  assert.ok(
    !JSON.stringify(rows(b.sales, b.code, true)).includes(parcel.phone),
  );
});
test("Bangkok midnight, empty rates, LINE raw signature", async () => {
  assert.equal(day("2026-12-13T17:00:00Z"), "2026-12-14");
  assert.deepEqual(await compare({} as Party), []);
  const body = Buffer.from("{}"),
    sig = createHmac("sha256", "test").update(body).digest("base64");
  assert.ok(verified(body, sig, "test"));
  assert.ok(!verified(Buffer.from("{ }"), sig, "test"));
  assert.ok(!verified(body, "", ""));
});
test("permissions, sandbox flags and rejected data", () => {
  const s = seed();
  const b = s.branches[0];
  const run = (command: Command, user: string) =>
    apply(s, { command, branch: b.code, key: crypto.randomUUID() }, user);
  for (const role of [
    "Owner",
    "Manager",
    "Staff",
    "Accountant",
    "Customer",
  ] as const) {
    const user = crypto.randomUUID();
    s.grants.push({ branch: b.code, user, role });
    assert.throws(() => run({ kind: "plan", plan: "Basic", price: 1 }, user));
    assert.throws(() =>
      run({ kind: "flag", service: "Water", on: true }, user),
    );
    if (role === "Accountant" || role === "Customer")
      assert.throws(() => run({ kind: "open", amount: 0 }, user));
    else
      assert.equal(
        run({ kind: "open", amount: 0 }, user).branches[0].shifts.length,
        b.shifts.length + 1,
      );
  }
  assert.deepEqual(
    run({ kind: "flag", service: "Water", on: true }, demoUser).branches[0]
      .flags,
    ["Water"],
  );
  assert.throws(() => run({ kind: "open", amount: 0.1 }, demoUser));
});
test("void preserves evidence, reverses stock, COD, gross profit and cash exactly once", () => {
  let s = seed();
  const staff = crypto.randomUUID();
  const branch = s.branches[0].code;
  s.grants.push({ branch, user: staff, role: "Staff" });
  function run(command: Command, user = demoUser) {
    s = apply(s, { branch, key: crypto.randomUUID(), command }, user);
  }
  run({ kind: "open", amount: 500 });
  const before = summary(s.branches[0], day());
  const parcel = { ...s.branches[0].sales[0].parcel!, cod: 5000 };
  const sale = {
    kind: "sale" as const,
    items: [{ sku: "BOX-A", qty: 1 }],
    packing: 0,
    discount: 0,
    tender: 99999,
    parcel,
  };
  run(sale);
  const undo = {
    kind: "void" as const,
    id: s.branches[0].sales[0].id,
    reason: "Duplicate",
  };
  assert.throws(() => run(undo, staff));
  assert.throws(() => run({ ...undo, reason: " " }));
  run(undo);
  assert.throws(() => run(undo));
  assert.throws(() =>
    run({ kind: "parcel", action: "settle", id: undo.id, reference: "COD" }),
  );
  const b = s.branches[0];
  assert.equal(b.products[0].qty, 64);
  assert.equal(b.sales[0].voided?.by, demoUser);
  assert.equal(shiftCash(b, b.shifts[0].id), 500);
  assert.deepEqual(summary(b, day()), before);
  run({ ...sale, parcel: { ...parcel, tracking: "DEMO-ONLY" } });
  assert.throws(() => run({ ...undo, id: s.branches[0].sales[0].id }));
  run(sale);
  run({ kind: "close", amount: 0 });
  assert.throws(() => run({ ...undo, id: s.branches[0].sales[0].id }));
});
