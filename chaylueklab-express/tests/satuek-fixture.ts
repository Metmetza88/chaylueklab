import { createHmac, randomBytes } from "node:crypto";
import {
  branch,
  oa,
  rules,
  type Carrier,
  type Binding,
  type Scope,
  type Sale,
  type Wire,
} from "../server/satuek-scan.ts";

export function sign(value: unknown, key: string): Wire {
  const raw = Buffer.from(JSON.stringify(value));
  return {
    raw,
    signature: createHmac("sha256", key).update(raw).digest("base64"),
  };
}
export function fixture(carrier: Carrier) {
  const now = Date.parse("2026-12-27T06:31:00.000Z");
  const rule = rules[carrier];
  const scope: Scope = {
    carrier,
    station: "TEST-STK",
    enabledForFixtures: true,
    secret: randomBytes(32).toString("hex"),
    lineSecret: randomBytes(32).toString("hex"),
    bot: "U" + "0".repeat(32),
  };
  const tracking = "TEST-" + carrier + "-1234";
  const sale: Sale = {
    id: "a301c2ee-f6d2-4e2c-b54c-200000000001",
    at: new Date(now - 600000).toISOString(),
    parcel: { carrier: rule.carrier, tracking },
  };
  const binding: Binding = {
    receipt: sale.id,
    branch,
    tracking,
    carrier,
    bot: scope.bot,
    user: "U" + "1".repeat(32),
    oa,
    nonce: "TEST-CONSENT-ONE",
    issuedAt: now - 500000,
    expiresAt: now + 600000,
    revoked: false,
  };
  const body = {
    mode: "fixture",
    app: rule.app,
    branch,
    station: scope.station,
    carrier,
    tracking,
    event: rule.event,
    eventId: "TEST-EVENT-001",
    signedAt: new Date(now - 1000).toISOString(),
    scan: {
      id: "TEST-SCAN-001",
      at: new Date(now - 60000).toISOString(),
      action: "TEST_CUSTODY_FROM_SHOP",
      by: "TEST_CARRIER_DRIVER",
    },
  };
  const line = {
    destination: scope.bot,
    events: [
      {
        type: "postback",
        mode: "active",
        timestamp: now - 400000,
        webhookEventId: "TEST-LINE-001",
        source: { type: "user", userId: binding.user },
        postback: { data: "test-consent=" + binding.nonce },
      },
    ],
  };
  const seen = new Set<string>();
  const reserve = async (key: string) => {
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  };
  const ctx = { now, sales: [sale], binding, reserve };
  return {
    scope,
    ctx,
    sale,
    body,
    line,
    seen,
    packet: () => sign(body, scope.secret),
    consent: () => sign(line, scope.lineSecret),
  };
}
