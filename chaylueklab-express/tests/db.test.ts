import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { walletBalance } from "../src/wallet";
import { seed } from "../src/demo";
import { PGlite } from "@electric-sql/pglite";
import { identify, project, run, throttle, type Query } from "../server/store";
import type { Command } from "../src/domain";
test("PostgreSQL RLS, atomic approvals, idempotency, roles, license suspension, throttle", async () => {
  const pg = new PGlite();
  try {
    await pg.exec(readFileSync("db/001.sql", "utf8"));
    const [admin, staff, customer, outsider] = Array.from({ length: 4 }, () =>
      crypto.randomUUID(),
    );
    await pg.query("insert into express.members values($1,'*','Super Admin')", [
      admin,
    ]);
    const tx = <T>(fn: (q: Query) => Promise<T>) =>
      pg.transaction(async (t) =>
        fn(
          async (sql, args) =>
            (await t.query<Record<string, unknown>>(sql, args)).rows,
        ),
      );
    const cmd = (
      actor: string,
      branch: string,
      command?: Command,
      key = crypto.randomUUID(),
    ) =>
      tx((q) => run(q, actor, command ? { key, branch, command } : undefined));
    const spec = {
      name: "Test",
      plan: "Basic",
      until: "2099-01-01",
      contract: "",
      equipment: "",
      setup: 0,
    };
    await cmd(admin, "HQ", { kind: "branch", code: "AA", ...spec });
    await cmd(admin, "AA", { kind: "grant", user: staff, role: "Staff" });
    const markup = { kind: "sandboxMarkup" as const, amount: 275 };
    await cmd(admin, "AA", markup);
    await assert.rejects(cmd(staff, "AA", { ...markup, amount: 1 }));
    const snapshot = await cmd(staff, "AA");
    assert.equal(snapshot.branches[0].sandboxMarkup, 275);
    assert.equal(project(snapshot, staff).branches[0].sandboxMarkup, undefined);
    const o = await cmd(customer, "HQ", {
      kind: "request",
      type: "apply",
      name: "Test",
      contact: "Demo",
      plan: "Basic",
    });
    assert.equal(o.branches.length, 0);
    assert.equal((await cmd(outsider, "HQ")).orders.length, 0);
    await cmd(admin, "AA", {
      kind: "branch",
      code: "BB",
      application: o.orders[0].id,
      ...spec,
    });
    assert.equal((await cmd(customer, "BB")).grants[0].role, "Owner");
    assert.equal(
      (await cmd(customer, "BB")).branches[0].sandboxMarkup,
      undefined,
    );
    assert.equal((await cmd(staff, "AA")).branches.length, 1);
    await cmd(admin, "AA", {
      kind: "packagePaid",
      amount: 490000,
      reference: "TR-1",
      referrer: "BB",
    });
    assert.equal(
      (await cmd(customer, "BB")).branches[0].rewards?.[0].amount,
      49000,
    );
    await assert.rejects(
      cmd(admin, "BB", {
        kind: "settlement",
        side: "payout",
        amount: 1,
        reference: "TR-1",
      }),
    );
    await cmd(admin, "BB", {
      kind: "settlement",
      side: "payout",
      amount: 10000,
      reference: "TR-2",
    });
    assert.equal(
      (await cmd(customer, "BB")).branches[0].settlements?.length,
      1,
    );
    await tx(async (q) => {
      await identify(q, staff);
      assert.equal(
        (await q("select * from express.branches where code='BB'")).length,
        0,
      );
      assert.equal(
        (
          await q(
            "update express.branches set data=data where code='BB' returning code",
          )
        ).length,
        0,
      );
    });
    await assert.rejects(
      tx(async (q) => {
        await identify(q, staff);
        await q("insert into express.members values($1,'BB','Owner')", [staff]);
      }),
      /row-level security/,
    );
    await assert.rejects(cmd(staff, "BB", { kind: "open", amount: 0 }));
    await assert.rejects(
      cmd(staff, "AA", { kind: "plan", plan: "Pro", price: 1 }),
    );
    await cmd(admin, "AA", { kind: "plan", plan: "Basic", price: 1 });
    assert.equal((await cmd(customer, "BB")).orders[0].price, 29900);
    await cmd(staff, "AA", { kind: "open", amount: 0 });
    const key = crypto.randomUUID(),
      sale = {
        kind: "sale" as const,
        packing: 200,
        items: [],
        discount: 0,
        tender: 200,
      };
    const device = (await cmd(staff, "AA")).branches[0].revision;
    await cmd(staff, "AA", sale, key);
    await assert.rejects(
      tx((q) =>
        run(q, staff, {
          key: crypto.randomUUID(),
          branch: "AA",
          command: sale,
          revision: device,
        }),
      ),
      /Stale branch/,
    );
    assert.equal(
      (await cmd(admin, "AA")).branches.find((b) => b.code === "AA")?.sales
        .length,
      1,
    );
    assert.equal(
      (await cmd(staff, "AA", sale, key)).branches[0].sales.length,
      1,
    );
    await assert.rejects(
      cmd(staff, "AA", { ...sale, tender: 300 }, key),
      /Duplicate key/,
    );
    // Both the receipt and the wallet movement must survive a retry together.
    await cmd(admin, "AA", {
      kind: "walletTopup",
      reference: "QA-CREDIT",
      amount: 3000,
      initialRates: [
        { carrier: "J&T Express", maxGrams: 3000, cost: 2000, sell: 2300 },
      ],
    });
    const creditSale = {
      ...sale,
      creditCharge: 2300,
      tender: 6000,
      parcel: {
        ...seed().branches[0].sales[0].parcel!,
        carrier: "J&T Express" as const,
        tracking: "",
        fee: 3500,
        cost: 2300,
      },
    };
    const receipt = crypto.randomUUID();
    await cmd(staff, "AA", creditSale, receipt);
    const again = await cmd(staff, "AA", creditSale, receipt);
    assert.equal(walletBalance(again.branches[0]), 700);
    assert.equal(
      project(again, staff).branches[0].wallet!.movements[0].providerCost,
      undefined,
    );
    await assert.rejects(cmd(staff, "AA", creditSale));
    assert.equal((await cmd(staff, "AA")).branches[0].sales.length, 2);
    await cmd(admin, "AA", { kind: "void", id: receipt, reason: "QA" });
    assert.equal(walletBalance((await cmd(staff, "AA")).branches[0]), 3000);
    assert.equal((await cmd(customer, "BB")).branches[0].wallet, undefined);
    await cmd(admin, "AA", {
      kind: "license",
      ...spec,
      code: "AA",
      active: false,
    });
    assert.equal((await cmd(staff, "AA")).branches.length, 0);
    await cmd(admin, "AA", {
      kind: "license",
      ...spec,
      code: "AA",
      active: true,
    });
    assert.equal((await cmd(staff, "AA")).branches.length, 1);
    await tx(async (q) => {
      for (let i = 1; i <= 91; i++)
        assert.equal(await throttle(q, staff), i <= 90);
    });
  } finally {
    await pg.close();
  }
});
