// Query spy only, not a SQL or RLS engine.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  previewFromExpress,
  type FixtureSession,
} from "../server/satuek-express.ts";
import { fixture } from "./satuek-fixture.ts";

test("adapter uses current actor, shared POS lock and a per-branch audit guard", async () => {
  const old = process.env.NODE_ENV;
  assert.ok(!old || old === "test");
  process.env.NODE_ENV = "test";
  try {
    const f = fixture("FLASH");
    let visible = false,
      isolation = "read committed";
    const history = new Set<string>();
    const actor = "88422b8f-c42b-465c-b8f0-7bf261126426";
    let seenLink = false;
    const tx: FixtureSession["tx"] = async (fn) => {
      let step = 0;
      seenLink = false;
      return fn(async (sql, args = []) => {
        step++;
        switch (step) {
          case 1:
            assert.equal(sql, "set local role express_runtime");
            return [];
          case 2:
            assert.match(sql, /express.actor/);
            assert.deepEqual(args, [actor]);
            return [];
          case 3:
            assert.match(sql, /transaction_isolation/);
            return [{ level: isolation }];
          case 4:
            assert.match(sql, /pg_advisory_xact_lock\(7100351\)/);
            return [];
          case 5:
            assert.match(sql, /express.branches/);
            assert.match(sql, /express.members/);
            assert.deepEqual(args, [f.body.branch]);
            return visible ? [{ sales: [f.sale] }] : [];
          case 6: {
            assert.ok(seenLink);
            assert.match(sql, /insert into express.audit/);
            assert.match(sql, /on conflict/);
            const [id, branch, digest] = args;
            assert.equal(branch, f.body.branch);
            assert.match(digest, /^[0-9a-f]{64}$/);
            if (history.has(digest)) return [];
            history.add(digest);
            return [{ id }];
          }
          default:
            throw Error("unexpected query");
        }
      });
    };
    const run = () =>
      previewFromExpress(
        {
          tx,
          actor,
          scope: f.scope,
          now: f.ctx.now,
          readCurrentLink: async () => {
            seenLink = true;
            return f.ctx.binding;
          },
        },
        f.packet(),
        f.consent(),
      );
    assert.equal((await run()).status, "hold");
    visible = true;
    isolation = "repeatable read";
    assert.equal((await run()).status, "hold");
    isolation = "read committed";
    f.ctx.binding.revoked = true;
    assert.equal((await run()).status, "hold");
    f.ctx.binding.revoked = false;
    assert.equal((await run()).status, "preview");
    assert.equal((await run()).status, "duplicate");
    assert.equal(history.size, 1);
  } finally {
    if (old === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = old;
  }
});
