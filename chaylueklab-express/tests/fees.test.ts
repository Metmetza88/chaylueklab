import { test } from "node:test";
import assert from "node:assert/strict";
import {
  apply,
  balances,
  summary,
  day,
  shareAmount,
  type Command,
} from "../src/domain";
import { seed, demoUser } from "../src/demo";
import { project } from "../server/store";
test("fees use snapshots, avoid negative commissions and reverse into credit", () => {
  let s = seed();
  const run = (command: Command, user = demoUser) => {
    s = apply(s, { key: crypto.randomUUID(), branch: "STK-01", command }, user);
  };
  run({ kind: "open", amount: 0 });
  const parcel = {
    ...s.branches[0].sales[0].parcel!,
    fee: 6500,
    cost: 4500,
    cod: 30000,
  };
  const sale = {
    kind: "sale" as const,
    items: [{ sku: "BOX-A", qty: 1 }],
    tender: 10000,
    parcel,
    discount: 0,
    packing: 1000,
  };
  run(sale);
  const id = s.branches[0].sales[0].id;
  assert.equal(summary(s.branches[0], day()).systemFee, 300);
  assert.equal(shareAmount(5, 1000), 1);
  assert.equal(shareAmount(-1, 1500), 0);
  const c = {
    kind: "settlement" as const,
    side: "collect" as const,
    amount: 200,
    reference: "Bank-001",
  };
  s.grants.push({ user: "owner", branch: "STK-01", role: "Owner" });
  assert.throws(() => run(c, "owner"));
  assert.throws(() => run({ ...c, amount: 301 }));
  run(c);
  assert.equal(balances(s.branches[0]).due, 100);
  assert.throws(() => run({ ...c, amount: 50, reference: "bank-001" }));
  run({ kind: "shares", system: 1000, referral: 2500 });
  assert.equal(s.branches[0].sales[0].share?.amount, 300);
  run({ kind: "void", id, reason: "Duplicate" });
  assert.equal(balances(s.branches[0]).due, -200);
  run({ ...sale, discount: 500 });
  assert.equal(balances(s.branches[0]).due, -50);
  run({ ...sale, discount: 3000 });
  assert.equal(s.branches[0].sales[0].share?.amount, 0);
});
test("package reward belongs only to the referrer and cannot be paid twice", () => {
  let s = seed();
  function run(command: Command, branch = "STK-01") {
    s = apply(s, { key: crypto.randomUUID(), branch, command }, demoUser);
  }
  run({
    kind: "branch",
    code: "BB",
    plan: "Pro",
    name: "B",
    setup: 0,
    contract: "",
    equipment: "",
    until: "2099-01-01",
  });
  const payment = {
    kind: "packagePaid" as const,
    amount: 490000,
    referrer: "BB",
    reference: "PKG-001",
  };
  assert.throws(() => run(payment, "BB"));
  run(payment);
  assert.throws(() => run({ ...payment, reference: "Again" }));
  const bb = () => balances(s.branches[1]);
  assert.equal(bb().payable, 49000);
  const payout = {
    kind: "settlement" as const,
    side: "payout" as const,
    reference: "bank-1",
    amount: 39000,
  };
  run(payout, "BB");
  assert.equal(bb().payable, 10000);
  assert.throws(() => run({ ...payout, reference: "bank-2" }, "BB"));
  run({ ...payout, amount: 10000, reference: "bank-2" }, "BB");
  assert.equal(bb().payable, 0);
  s.grants.push({ user: "staff", role: "Staff", branch: "BB" });
  const view = project(s, "staff");
  assert.equal(view.branches.length, 1);
  assert.equal(view.branches[0].rewards, undefined);
  assert.equal(view.branches[0].settlements, undefined);
});
