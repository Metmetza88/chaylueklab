// Offline protocol only. No HTTP handler, transport, credentials or production flag.
import {
  createHash,
  createHmac,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";

export const oa = "@699pewdz";
export const branch = "STK-01"; // PR example branch, allowed for fixtures only
export const rules = {
  JT: { app: "YoYi", carrier: "J&T Express", event: "TEST_JT_DRIVER_SCAN" },
  FLASH: {
    app: "My Express",
    carrier: "Flash Express",
    event: "TEST_FLASH_DRIVER_SCAN",
  },
  EMS: {
    app: "My Express",
    carrier: "ไปรษณีย์ไทย / EMS",
    event: "TEST_EMS_DRIVER_SCAN",
  },
} as const;
export type Carrier = keyof typeof rules;
export type Sale = {
  id: string;
  at: string;
  parcel?: { carrier: string; tracking: string };
  voided?: unknown;
  returned?: unknown;
  pickup?: unknown;
};
export type Wire = { raw: Buffer; signature: string };
export type Verify = (
  body: Buffer,
  signature: string,
  secret: string,
) => boolean;
export type Binding = {
  receipt: string;
  branch: string;
  tracking: string;
  carrier: Carrier;
  bot: string;
  user: string;
  oa: string;
  nonce: string;
  issuedAt: number;
  expiresAt: number;
  revoked: boolean;
};
export type Scope = {
  carrier: Carrier;
  station: string;
  secret: string;
  lineSecret: string;
  bot: string;
  enabledForFixtures: boolean;
};
export type Preview = {
  status: "preview";
  sent: false;
  retryKey: string;
  messages: [{ type: "text"; text: string }];
};
export type Result = Preview | { status: "hold" | "duplicate"; sent: false };
export const hold = (): Result => ({ status: "hold", sent: false });
export type Context = {
  now: number;
  sales: Sale[];
  binding: Binding | null;
  // Must run inside the same transaction as the POS and consent reads.
  reserve: (digest: string, id: string) => Promise<boolean>;
};

export const fixtureVerify: Verify = (raw, signature, key) => {
  const expected = createHmac("sha256", key).update(raw).digest("base64");
  const got = Buffer.from(signature);
  return (
    !!key &&
    got.length === expected.length &&
    timingSafeEqual(got, Buffer.from(expected))
  );
};

function unpack(packet: Wire, secret: string, verify: Verify) {
  if (
    !packet ||
    !Buffer.isBuffer(packet.raw) ||
    packet.raw.length > 16384 ||
    typeof packet.signature !== "string" ||
    packet.signature.length > 100 ||
    !secret ||
    !verify(packet.raw, packet.signature, secret)
  )
    return null;
  try {
    return JSON.parse(packet.raw.toString("utf8"));
  } catch {
    return null;
  }
}
const token = (s: unknown) =>
  typeof s === "string" && /^TEST-[A-Z0-9-]{3,60}$/.test(s);
function iso(s: unknown) {
  if (
    typeof s !== "string" ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(s)
  )
    return NaN;
  const time = Date.parse(s);
  return Number.isFinite(time) && new Date(time).toISOString() === s
    ? time
    : NaN;
}
function fields(obj: unknown, list: string) {
  return (
    !!obj &&
    typeof obj === "object" &&
    !Array.isArray(obj) &&
    Object.keys(obj).sort().join(" ") === list.split(" ").sort().join(" ")
  );
}

// All external data are synthetic. Route, keys and expected station come from
// server-side scope, never from the event. These are NOT carrier status codes.
function decode(scope: Scope, packet: Wire, now: number) {
  if (
    scope.enabledForFixtures !== true ||
    !Object.hasOwn(rules, scope.carrier) ||
    !token(scope.station) ||
    !scope.secret ||
    !scope.lineSecret ||
    scope.secret === scope.lineSecret ||
    !Number.isSafeInteger(now)
  )
    return;
  const rule = rules[scope.carrier];
  const e = unpack(packet, scope.secret, fixtureVerify);
  if (
    !fields(
      e,
      "mode app branch station carrier tracking event eventId scan signedAt",
    ) ||
    e.mode !== "fixture" ||
    e.branch !== branch ||
    e.app !== rule.app ||
    e.station !== scope.station ||
    e.carrier !== scope.carrier ||
    e.event !== rule.event ||
    !token(e.tracking) ||
    !token(e.eventId) ||
    !fields(e.scan, "id at action by") ||
    !token(e.scan.id) ||
    e.scan.action !== "TEST_CUSTODY_FROM_SHOP" ||
    e.scan.by !== "TEST_CARRIER_DRIVER"
  )
    return;
  const signed = iso(e.signedAt),
    at = iso(e.scan.at);
  if (!(
    now - 300000 <= signed &&
    signed <= now &&
    at <= signed &&
    at >= now - 86400000
  ))
    return;
  return { tracking: String(e.tracking), at, label: rule.carrier };
}

// A server-created, current link + signed, explicit 1:1 consent for that link.
// A LINE postback alone cannot confirm a carrier scan.
function permitted(
  b: Binding | null,
  sale: Sale,
  scope: Scope,
  packet: Wire,
  now: number,
  verify: Verify,
) {
  if (
    b?.revoked !== false ||
    b.receipt !== sale.id ||
    b.oa !== oa ||
    b.branch !== branch ||
    b.carrier !== scope.carrier ||
    b.tracking !== sale.parcel?.tracking ||
    b.bot !== scope.bot ||
    !/^U[0-9a-f]{32}$/.test(b.bot) ||
    !/^U[0-9a-f]{32}$/.test(b.user) ||
    b.user === b.bot ||
    !token(b.nonce) ||
    !Number.isSafeInteger(b.issuedAt) ||
    !Number.isSafeInteger(b.expiresAt) ||
    b.expiresAt <= now
  )
    return false;
  const body = unpack(packet, scope.lineSecret, verify);
  if (
    body?.destination !== b.bot ||
    !Array.isArray(body.events) ||
    body.events.length !== 1
  )
    return false;
  const e = body.events[0];
  return (
    e?.type === "postback" &&
    e.mode === "active" &&
    token(e.webhookEventId) &&
    e.source?.type === "user" &&
    e.source.userId === b.user &&
    e.postback?.data === "test-consent=" + b.nonce &&
    Number.isSafeInteger(e.timestamp) &&
    b.issuedAt <= e.timestamp &&
    e.timestamp <= now
  );
}

export async function preview(
  scope: Scope,
  packet: Wire,
  consent: Wire,
  ctx: Context,
  verifyLine: Verify = fixtureVerify,
): Promise<Result> {
  const scan = decode(scope, packet, ctx.now);
  if (!scan) return hold();
  const matches = ctx.sales.filter(
    (s) => s.parcel?.tracking?.toUpperCase() === scan.tracking,
  );
  const sale = matches[0];
  if (
    matches.length !== 1 ||
    !sale?.id ||
    sale.voided ||
    sale.returned ||
    sale.parcel?.carrier !== scan.label ||
    sale.parcel.tracking !== scan.tracking ||
    !(iso(sale.at) <= scan.at) ||
    !permitted(ctx.binding, sale, scope, consent, ctx.now, verifyLine)
  )
    return hold();

  // Independent of actor, delivery ID, callback source, time and consent replay.
  const digest = createHash("sha256")
    .update(
      JSON.stringify([
        "satuek-preview-v1",
        oa,
        branch,
        scope.carrier,
        scan.tracking,
        "driver-accepted",
      ]),
    )
    .digest("hex");
  const retryKey = randomUUID();
  const local = new Date(scan.at + 7 * 3600000).toISOString();
  const text =
    "[ทดสอบ] " +
    scan.label +
    " สแกนรับพัสดุจากร้านแล้ว\n" +
    "เลขพัสดุลงท้าย " +
    scan.tracking.slice(-4) +
    " • " +
    local.slice(11, 16) +
    " น. (เวลาไทย)\n" +
    "J&T Home ซอยโรงพยาบาลสตึก";
  if (!(await ctx.reserve(digest, retryKey)))
    return { status: "duplicate", sent: false };
  // Intentionally omit 'to' and all access tokens. No send-capable request exists.
  return {
    status: "preview",
    sent: false,
    retryKey,
    messages: [{ type: "text", text }],
  };
}

// The staff path cannot call reserve or generate a LINE message.
export function staffReview(
  role: string,
  sale: Sale,
  tracking: string,
  proofRef: string,
) {
  if (
    !["Staff", "Manager", "Owner"].includes(role) ||
    !sale.parcel ||
    sale.returned ||
    sale.voided ||
    !token(tracking) ||
    sale.parcel.tracking !== tracking ||
    !token(proofRef) ||
    !Object.values(rules).some((r) => r.carrier === sale.parcel?.carrier)
  )
    return hold();
  return {
    status: "review-only",
    sent: false,
    last4: tracking.slice(-4),
  } as const;
}
