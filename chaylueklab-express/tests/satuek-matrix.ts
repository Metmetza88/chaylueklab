import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { TestContext } from "node:test";
import { identify, type Query } from "../server/store.ts";
import {
  previewFromExpress,
  type FixtureSession,
} from "../server/satuek-express.ts";
import { branch } from "../server/satuek-scan.ts";
import { fixture, sign } from "./satuek-fixture.ts";

type Tx = FixtureSession["tx"];
const kind = "satuek_scan_preview_v1";

// 'setup' owns an empty disposable cluster. All app and RLS checks use 'tx'
// then identify(), never the schema owner's unscoped queries.
export async function matrix(
  t: TestContext,
  setup: Query,
  tx: Tx,
  native = false,
) {
  const owner = randomUUID(),
    manager = randomUUID(),
    staff = randomUUID(),
    accountant = randomUUID();
  const other = randomUUID(),
    nobody = randomUUID();
  for (const [id, role, code] of [
    [owner, "Owner", branch],
    [manager, "Manager", branch],
    [staff, "Staff", branch],
    [accountant, "Accountant", branch],
    [other, "Owner", "BB"],
  ]) {
    await setup("insert into express.members values($1,$2,$3)", [
      id,
      code,
      role,
    ]);
  }
  const cases = [fixture("JT"), fixture("FLASH"), fixture("EMS")];
  for (const f of cases) f.ctx.binding.receipt = f.sale.id = randomUUID();
  const data = {
    code: branch,
    active: true,
    until: "2099-01-01",
    sales: cases.map((f) => f.sale),
    sandboxJobs: [{ stage: "pickup", ticket: "TEST-TICKET" }],
    wallet: { movements: [] },
  };
  for (const code of [branch, "BB"])
    await setup("insert into express.branches values($1,$2::text::jsonb)", [
      code,
      JSON.stringify({ ...data, code }),
    ]);
  const asActor = (actor: string, sql: string, args: string[] = []) =>
    tx(async (q) => {
      await identify(q, actor);
      const [role] = await q(
        "select current_user as name, row_security_active('express.audit') as rls",
      );
      assert.equal(role.name, "express_runtime");
      assert.equal(role.rls, true);
      return q(sql, args);
    });
  const write = (actor: string, code: string, digest: string, as = actor) =>
    asActor(
      actor,
      "insert into express.audit(actor,id,at,code,kind,digest) values($1,$2,now(),$3,$4,$5)",
      [as, randomUUID(), code, kind, digest],
    );
  const rejected = { code: "42501" };
  const save = async (active: boolean, until: string) =>
    setup("update express.branches set data=$2::text::jsonb where code=$1", [
      branch,
      JSON.stringify({ ...data, active, until }),
    ]);
  const readSale =
    "select data->'sales' as sales from express.branches where code=$1";
  const audit = "select id,digest from express.audit where code=$1 and kind=$2";
  await t.test(
    "RLS is active, hides other branches and preserves ordinary POS audit",
    async () => {
      assert.equal((await asActor(other, readSale, [branch])).length, 0);
      assert.equal((await asActor(owner, readSale, ["BB"])).length, 0);
      assert.equal(
        (
          await asActor(
            other,
            "update express.branches set data=data where code=$1 returning code",
            [branch],
          )
        ).length,
        0,
      );
      assert.equal((await asActor(staff, readSale, [branch])).length, 1);
      await asActor(
        staff,
        "insert into express.audit values(express.uid(),$1,now(),$2,'sale','fixture')",
        [randomUUID(), branch],
      );
      await assert.rejects(write(owner, "BB", "test"), rejected);
      await assert.rejects(write(manager, branch, "test", owner), rejected);
    },
  );
  for (const f of cases) {
    const session = {
      tx,
      actor: owner,
      scope: f.scope,
      now: f.ctx.now,
      readCurrentLink: async () => f.ctx.binding,
    };
    const run = (actor: string, transaction = tx, packet = f.packet()) =>
      previewFromExpress(
        { ...session, actor, tx: transaction },
        packet,
        f.consent(),
      );
    await t.test(
      f.body.carrier + " / blocked roles, wrong branch and revoked consent",
      async () => {
        for (const actor of [other, nobody, staff, accountant]) {
          assert.equal((await run(actor)).status, "hold");
          await assert.rejects(
            write(actor, branch, "fixture-" + f.body.carrier),
            rejected,
          );
        }
        f.ctx.binding.revoked = true;
        assert.equal((await run(owner)).status, "hold");
        f.ctx.binding.revoked = false;
        for (const change of [
          { branch: "BB" },
          { event: "pickup" },
          { tracking: "TEST-MISSING" },
        ]) {
          assert.equal(
            (
              await run(
                owner,
                tx,
                sign({ ...f.body, ...change }, f.scope.secret),
              )
            ).status,
            "hold",
          );
        }
      },
    );
    await t.test(
      f.body.carrier + " / suspended and expired branch",
      async () => {
        try {
          for (const [active, until] of [
            [false, data.until],
            [true, "2001-01-01"],
          ] as const) {
            await save(active, until);
            assert.equal((await asActor(owner, readSale, [branch])).length, 0);
            assert.equal((await run(manager)).status, "hold");
            await assert.rejects(write(owner, branch, "fixture"), rejected);
          }
        } finally {
          await save(true, data.until);
        }
      },
    );
    await t.test(
      f.body.carrier + " / rollback, retries and unique receipt",
      async () => {
        const rollback: Tx = (fn) =>
          tx(async (q) => {
            const value = await fn(q);
            assert.equal((value as { status: string }).status, "preview");
            throw Error("fixture rollback");
          });
        await assert.rejects(run(owner, rollback), /fixture rollback/);
        const pids = new Set<unknown>();
        const race: Tx = (fn) =>
          tx(async (q) => {
            if (native)
              pids.add((await q("select pg_backend_pid() as pid"))[0].pid);
            return fn(q);
          });
        const attempts = Array.from({ length: native ? 12 : 2 }, (_, i) =>
          run(
            i % 2 ? manager : owner,
            race,
            sign({ ...f.body, eventId: "TEST-SCAN-" + i }, f.scope.secret),
          ),
        );
        const results = await Promise.all(attempts);
        if (native) assert.ok(pids.size > 1, "expected more than one backend");
        const previews = results.filter((r) => r.status === "preview");
        assert.equal(previews.length, 1);
        assert.equal(
          results.filter((r) => r.status === "duplicate").length,
          attempts.length - 1,
        );
        assert.ok(results.every((r) => r.sent === false));
        const [entry] = await asActor(manager, audit + " and id=$3", [
          branch,
          kind,
          previews[0].retryKey,
        ]);
        assert.match(String(entry.digest), /^[0-9a-f]{64}$/);
        await assert.rejects(write(manager, branch, String(entry.digest)), {
          code: "23505",
        });
        assert.equal((await asActor(other, audit, [branch, kind])).length, 0);
        assert.equal((await run(owner)).status, "duplicate");
      },
    );
  }
  await t.test(
    "three audit keys only, no sales, wallet or sandbox changes",
    async () => {
      assert.equal((await setup(audit, [branch, kind])).length, 3);
      assert.deepEqual(
        await setup("select data from express.branches where code=$1", [
          branch,
        ]),
        [{ data }],
      );
      assert.deepEqual(
        await setup("select data from express.branches where code='BB'"),
        [{ data: { ...data, code: "BB" } }],
      );
    },
  );
}
