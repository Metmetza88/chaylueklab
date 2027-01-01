import { test } from "node:test";
import assert from "node:assert/strict";
import { preview, staffReview, type Carrier } from "../server/satuek-scan.ts";
import { fixture, sign } from "./satuek-fixture.ts";

type Fixture = ReturnType<typeof fixture>;
const go = (f: Fixture) => preview(f.scope, f.packet(), f.consent(), f.ctx);
const held = { status: "hold", sent: false };
for (const carrier of ["JT", "FLASH", "EMS"] as Carrier[]) {
  test(carrier + " scoped, signed scan -> masked preview only", async () => {
    const f = fixture(carrier);
    const result = await go(f);
    assert.equal(result.status, "preview");
    assert.equal(result.sent, false);
    assert.match(result.messages[0].text, /1234 • 13:30/);
    assert.ok(result.messages[0].text.includes(f.sale.parcel!.carrier));
    assert.ok(!JSON.stringify(result).includes(f.ctx.binding.user));
    assert.ok(!JSON.stringify(result).includes(f.body.tracking));
    assert.ok(!("to" in result));
    assert.match(result.retryKey, /^[a-f0-9-]{36}$/);
  });
  test(
    carrier + " 32 concurrent deliveries + changed event/scan id",
    async () => {
      const f = fixture(carrier);
      const results = await Promise.all(
        Array.from({ length: 32 }, () => go(f)),
      );
      assert.equal(results.filter((r) => r.status === "preview").length, 1);
      assert.equal(results.filter((r) => r.status === "duplicate").length, 31);
      f.body.eventId = "TEST-OTHER";
      f.body.scan.id = "TEST-SECOND";
      assert.equal((await go(f)).status, "duplicate");
      assert.equal(f.seen.size, 1);
    },
  );
  test(
    carrier + " reject booking, POS pickup, driver assignment and transit",
    async () => {
      const f = fixture(carrier);
      f.sale.pickup = "TEST-MANUAL-REF";
      for (const event of [
        "booking",
        "confirmed",
        "calltopickup",
        "pickup",
        "collecting",
        "ASSIGNED",
        "SHOP_RECEIVED",
        "IN_TRANSIT",
        "DELIVERED",
        "103",
        "unknown",
      ]) {
        f.body.event = event as typeof f.body.event;
        assert.deepEqual(await go(f), held);
      }
      assert.deepEqual(
        await preview(
          f.scope,
          sign(
            { stage: "pickup", ticket: "TEST-TKT", pickup: "TEST-PICKUP" },
            f.scope.secret,
          ),
          f.consent(),
          f.ctx,
        ),
        held,
      );
      assert.equal(f.seen.size, 0);
    },
  );
  test(carrier + " staff evidence stays internal", () => {
    const f = fixture(carrier);
    assert.equal(
      staffReview("Staff", f.sale, f.body.tracking, "TEST-POD").status,
      "review-only",
    );
    for (const role of ["Accountant", "Customer", "outsider"])
      assert.deepEqual(
        staffReview(role, f.sale, f.body.tracking, "TEST-POD"),
        held,
      );
    assert.deepEqual(staffReview("Staff", f.sale, f.body.tracking, ""), held);
    assert.deepEqual(
      staffReview("Staff", f.sale, "TEST-WRONG", "TEST-POD"),
      held,
    );
    assert.equal(f.seen.size, 0);
  });
}

const invalid: Record<string, (f: Fixture) => void> = {
  "scope off": (f) => {
    f.scope.enabledForFixtures = false;
  },
  "wrong app": (f) => {
    f.body.app = "My Express";
  },
  "wrong branch": (f) => {
    f.body.branch = "TEST-BB";
  },
  "wrong station": (f) => {
    f.body.station = "TEST-BB";
  },
  "wrong carrier": (f) => {
    f.body.carrier = "EMS";
  },
  sandbox: (f) => {
    f.body.mode = "sandbox";
  },
  "no scan id": (f) => {
    f.body.scan.id = "";
  },
  "missing scan": (f) => {
    Reflect.deleteProperty(f.body, "scan");
  },
  "wrong operator": (f) => {
    f.body.scan.by = "STAFF";
  },
  "wrong action": (f) => {
    f.body.scan.action = "PRINT_LABEL";
  },
  "pre-sale": (f) => {
    f.body.scan.at = new Date(f.ctx.now - 660000).toISOString();
  },
  future: (f) => {
    f.body.scan.at = new Date(f.ctx.now + 1000).toISOString();
  },
  "stale signature": (f) => {
    f.body.signedAt = new Date(f.ctx.now - 301000).toISOString();
  },
  "invalid date": (f) => {
    f.body.scan.at = "2026-02-31T00:00:00.000Z";
  },
  "scan too old": (f) => {
    f.sale.at = "2026-12-21T00:00:00.000Z";
    f.body.scan.at = "2026-12-23T00:00:00.000Z";
  },
  "unexpected verified flag": (f) => {
    Object.assign(f.body, { verified: true });
  },
  "recipient injection": (f) => {
    Object.assign(f.body, { to: f.ctx.binding.user });
  },
  "tracking mismatch": (f) => {
    f.body.tracking = "TEST-UNKNOWN";
  },
  "no sale": (f) => {
    f.ctx.sales = [];
  },
  "duplicate sale": (f) => {
    f.ctx.sales.push({ ...f.sale, id: "other" });
  },
  "different POS carrier": (f) => {
    f.sale.parcel!.carrier = "Flash Express";
  },
  voided: (f) => {
    f.sale.voided = {};
  },
  returned: (f) => {
    f.sale.returned = "TEST-RET";
  },
  "missing link": (f) => {
    Object.assign(f.ctx, { binding: null });
  },
  "wrong receipt": (f) => {
    f.ctx.binding.receipt = "other";
  },
  "wrong OA": (f) => {
    f.ctx.binding.oa = "@other";
  },
  "link revoked": (f) => {
    f.ctx.binding.revoked = true;
  },
  "link expired": (f) => {
    f.ctx.binding.expiresAt = f.ctx.now;
  },
  "link for another tracking": (f) => {
    f.ctx.binding.tracking = "TEST-OTHER";
  },
  "link for another branch": (f) => {
    f.ctx.binding.branch = "TEST-BB";
  },
  "wrong destination": (f) => {
    f.line.destination = "U" + "a".repeat(32);
  },
  "wrong customer": (f) => {
    f.line.events[0].source.userId = "U" + "2".repeat(32);
  },
  "group chat": (f) => {
    f.line.events[0].source.type = "group";
  },
  "pre-link consent": (f) => {
    f.line.events[0].timestamp = 0;
  },
  "nonce mismatch": (f) => {
    f.line.events[0].postback.data = "test-consent=TEST-ABC";
  },
  "line ping only": (f) => {
    f.line.events = [];
  },
  "batch needs routing": (f) => {
    f.line.events.push(f.line.events[0]);
  },
  "invalid carrier signature": (f) => {
    const p = f.packet();
    p.signature = "bad";
    f.packet = () => p;
  },
  "invalid LINE signature": (f) => {
    const p = f.consent();
    p.signature = "bad";
    f.consent = () => p;
  },
  "raw body changed": (f) => {
    const p = f.packet();
    p.raw = Buffer.concat([p.raw, Buffer.from(" ")]);
    f.packet = () => p;
  },
  "reused keys": (f) => {
    f.scope.secret = f.scope.lineSecret;
  },
  "arbitrary tracking blocked": (f) => {
    f.body.tracking =
      f.sale.parcel!.tracking =
      f.ctx.binding.tracking =
        "XX123456789TH";
  },
};
for (const [name, change] of Object.entries(invalid)) {
  test("hold / " + name, async () => {
    const f = fixture("JT");
    change(f);
    assert.deepEqual(await go(f), held);
    assert.equal(f.seen.size, 0);
  });
}
test("reserve failure produces no successful result", async () => {
  const f = fixture("EMS");
  f.ctx.reserve = async () => {
    throw Error("rollback");
  };
  await assert.rejects(go(f), /rollback/);
  assert.equal(f.seen.size, 0);
});
