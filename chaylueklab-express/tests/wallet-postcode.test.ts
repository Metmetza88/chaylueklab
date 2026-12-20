import { test } from "node:test";
import assert from "node:assert/strict";
import { apply, day, shiftCash, type Command } from "../src/domain.ts";
import { seed, demoUser } from "../src/demo.ts";
import { walletBalance, walletRate, walletDay } from "../src/wallet.ts";
import { project } from "../server/store.ts";
import { areasFor, formatArea, splitAddress } from "../src/postcode.ts";
import { destinations, stuek } from "../src/stuek.ts";
import rows from "@riz007/thai-address-data";
test("offline Thai data, shared postcodes, Bangkok districts and Stuek test routes", () => {
  assert.equal(new Set(rows.map((x) => x.province)).size, 77);
  assert.ok(areasFor("๓๑๑๕๐").some((a) => a.district === "แคนดง"));
  assert.ok(
    areasFor("31150").some((a) => formatArea(a) === "ต.สตึก อ.สตึก จ.บุรีรัมย์"),
  );
  assert.ok(
    areasFor("10400").some(
      (a) => formatArea(a) === "แขวงถนนพญาไท เขตราชเทวี กรุงเทพมหานคร",
    ),
  );
  for (const x of [stuek, ...destinations])
    assert.ok(
      areasFor(x.postcode).some(
        (a) =>
          a.subdistrict === x.district &&
          a.district === x.state &&
          a.province === x.province,
      ),
    );
  assert.equal(areasFor("3115").length, 0);
  assert.equal(areasFor("99999").length, 0);
  assert.equal(splitAddress("10/31150"), undefined);
  assert.equal(splitAddress("ทดสอบ ๑๒ ๓๑๑๕๐")?.zip, "31150");
  assert.equal(
    splitAddress("ทดสอบ 8/2 ต.สตึก อ.สตึก จ.บุรีรัมย์ 31150")?.line,
    "ทดสอบ 8/2",
  );
  assert.equal(
    splitAddress("8/2 แขวงถนนพญาไท เขตราชเทวี กรุงเทพมหานคร 10400")?.area
      ?.district,
    "ราชเทวี",
  );
});
const rate = {
  carrier: "J&T Express" as const,
  maxGrams: 3000,
  cost: 2000,
  sell: 2300,
};
const credit: Command = {
  kind: "walletTopup",
  amount: 10000,
  reference: "DEMO-1",
  initialRates: [rate],
};
function fixture() {
  let s = seed();
  const branch = "STK-01";
  for (const role of ["Owner", "Manager", "Accountant", "Staff"] as const)
    s.grants.push({ role, user: role, branch });
  const run = (
    command: Command,
    user = demoUser,
    key = crypto.randomUUID(),
    at = new Date().toISOString(),
  ) => {
    s = apply(s, { command, key, branch }, user, at);
    return key;
  };
  const sale = {
    kind: "sale" as const,
    creditCharge: 2300,
    parcel: {
      ...s.branches[0].sales[0].parcel!,
      fee: 3500,
      cost: 2300,
      carrier: rate.carrier,
      weight: 1,
      tracking: "",
    },
    tender: 4000,
    packing: 0,
    discount: 0,
    items: [],
  };
  return {
    run,
    sale,
    branch,
    get b() {
      return s.branches[0];
    },
    get s() {
      return s;
    },
  };
}
test("only admin can credit, replays and cross-branch references cannot duplicate funds", () => {
  const f = fixture();
  for (const role of ["Owner", "Manager", "Accountant", "Staff", "Customer"]) {
    assert.throws(() => f.run(credit, role));
    assert.throws(() => f.run({ kind: "walletMode", enabled: false }, role));
    assert.throws(() => f.run({ kind: "walletRate", rate }, role));
  }
  const key = f.run(credit);
  f.run(credit, demoUser, key);
  assert.throws(() =>
    f.run({ ...credit, initialRates: undefined, reference: " demo-1 " }),
  );
  assert.equal(walletBalance(f.b), 10000);
  assert.throws(() =>
    f.run({ kind: "walletTopup", amount: 0, reference: "000" }),
  );
  assert.throws(() =>
    f.run({ kind: "walletRate", rate: { ...rate, sell: 1 } }),
  );
  f.s.branches.push({ ...structuredClone(f.b), code: "AA", wallet: undefined });
  assert.throws(() =>
    apply(
      f.s,
      { command: credit, key: crypto.randomUUID(), branch: "AA" },
      demoUser,
    ),
  );
  assert.equal(walletBalance(f.s.branches[1]), 0);
});
test("approval is single use and never initiated or approved by staff", () => {
  const f = fixture();
  const request = {
    kind: "walletRequest" as const,
    amount: 5000,
    reference: "SUPPORT-1",
  };
  assert.throws(() => f.run(request, "Staff"));
  const id = f.run(request, "Owner");
  assert.equal(walletBalance(f.b), 0);
  assert.throws(() => f.run(request, "Manager"));
  const cmd = { kind: "walletReview" as const, request: id, approve: true };
  assert.throws(() => f.run(cmd, "Manager"));
  f.run(cmd);
  assert.throws(() => f.run(cmd));
  const other = f.run({ ...request, reference: "SUPPORT-2" }, "Manager");
  f.run({ ...cmd, request: other, approve: false });
  assert.throws(() => f.run({ ...cmd, request: other }));
  assert.equal(walletBalance(f.b), 5000);
});
test("branch wallet recomputes tariffs, rejects overdrafts, hides platform costs and restores the original debit once", () => {
  const f = fixture();
  f.run(credit);
  const shift = f.run({ kind: "open", amount: 0 }, "Staff");
  assert.equal(walletRate(f.b, rate.carrier, 3)?.sell, 2300);
  for (const sale of [
    { ...f.sale, creditCharge: undefined },
    { ...f.sale, creditCharge: 1, parcel: { ...f.sale.parcel, cost: 1 } },
    { ...f.sale, parcel: { ...f.sale.parcel, weight: 3.001 } },
    { ...f.sale, tender: 0 },
  ])
    assert.throws(() => f.run(sale, "Staff"));
  assert.equal(walletBalance(f.b), 10000);
  const key = f.run(f.sale, "Staff");
  f.run(f.sale, "Staff", key);
  assert.equal(walletBalance(f.b), 7700);
  assert.equal(shiftCash(f.b, shift), 3500);
  assert.equal(f.b.sales[0].share, undefined);
  for (const u of ["Staff", "Owner", "Manager", "Accountant"]) {
    const view = project(f.s, u).branches[0];
    assert.equal(view.wallet!.rates[0].cost, undefined);
    assert.equal(view.wallet!.movements[0].providerCost, undefined);
    assert.equal(view.sales[0].parcel?.cost, 2300);
    assert.equal(walletBalance(view), 7700);
  }
  assert.equal(walletDay([f.b], day()).profit, 300);
  f.run({ kind: "walletRate", rate: { ...rate, sell: 9000 } });
  assert.throws(() =>
    f.run({
      ...f.sale,
      creditCharge: 9000,
      parcel: { ...f.sale.parcel, cost: 9000 },
    }),
  );
  f.run({ kind: "walletMode", enabled: false });
  const reversal = { kind: "void" as const, id: key, reason: "QA" };
  assert.throws(() => f.run(reversal, "Staff"));
  f.run(reversal, "Manager");
  assert.throws(() => f.run(reversal, "Manager"));
  assert.equal(walletBalance(f.b), 10000);
  assert.equal(shiftCash(f.b, shift), 0);
  assert.equal(walletDay([f.b], day()).profit, 0);
});
test("daily profit in Bangkok reverses on refund day and excludes top-ups and product sales", () => {
  const f = fixture();
  const before = day() + "T16:59:00.000Z",
    after = day() + "T17:01:00.000Z";
  f.run(credit);
  f.run({ kind: "open", amount: 0 });
  f.run({
    kind: "sale",
    items: [{ sku: "BOX-A", qty: 1 }],
    packing: 0,
    discount: 0,
    tender: 1300,
  });
  const id = f.run(f.sale, demoUser, crypto.randomUUID(), before);
  f.run(
    { kind: "void", id, reason: "test" },
    demoUser,
    crypto.randomUUID(),
    after,
  );
  assert.equal(walletDay([f.b], day(before)).profit, 300);
  assert.equal(walletDay([f.b], day(after)).profit, -300);
  assert.equal(walletBalance(f.b), 10000);
});
