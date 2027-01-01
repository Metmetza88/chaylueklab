// Regression checks for the original PR 65 LINE endpoint, without HTTP.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import type { IncomingMessage, ServerResponse } from "node:http";
import webhook from "../api/line.ts";
import { fixture, sign } from "./satuek-fixture.ts";
import { fixtureVerify, type Wire } from "../server/satuek-scan.ts";
import { verified } from "../server/line.ts";

test("unchanged LINE endpoint accepts empty check only and rejects tampering", async () => {
  const f = fixture("JT");
  const saved = process.env.EXPRESS_LINE_SECRET;
  process.env.EXPRESS_LINE_SECRET = f.scope.lineSecret;
  try {
    async function status(packet: Wire) {
      const req = Object.assign(Readable.from([packet.raw]), {
        method: "POST",
        headers: { "x-line-signature": packet.signature },
      });
      const res = { statusCode: 0, end() {} };
      await webhook(
        req as unknown as IncomingMessage,
        res as unknown as ServerResponse,
      );
      return res.statusCode;
    }
    const packet = f.consent();
    for (const check of [fixtureVerify, verified]) {
      assert.ok(check(packet.raw, packet.signature, f.scope.lineSecret));
      assert.ok(!check(packet.raw, packet.signature, f.scope.secret));
    }
    assert.equal(await status(sign({ events: [] }, f.scope.lineSecret)), 200);
    assert.equal(await status(packet), 503);
    assert.equal(await status({ ...packet, signature: "wrong" }), 401);
  } finally {
    if (saved === undefined) delete process.env.EXPRESS_LINE_SECRET;
    else process.env.EXPRESS_LINE_SECRET = saved;
  }
});
