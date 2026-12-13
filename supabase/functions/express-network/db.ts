import postgres from "npm:postgres@3.4.7";

export const db = postgres(Deno.env.get("SUPABASE_DB_URL") ?? "", {
  prepare: false,
  max: 2,
  idle_timeout: 10,
  connect_timeout: 5,
});

export type Db = postgres.TransactionSql;

export interface SessionUser {
  username: string;
  name: string;
  role: "admin" | "store";
  store_id: string | null;
}

type Payload = Record<string, unknown>;
type ShipmentStatus = "received" | "handed" | "delivered" | "cancelled";

interface StoreRow {
  id: string;
  name: string;
  province: string;
  owner: string;
  username: string;
  package_id: "software" | "franchise";
  fee: number;
  referrer_id: string | null;
  status: "active" | "pending";
  created_at: Date;
  paid_at: Date | null;
  referral_bp: number | null;
  referral_fee: number;
}

interface ShipmentRow {
  id: string;
  store_id: string;
  carrier: string;
  tracking: string;
  recipient: string;
  weight: number;
  price: number;
  cost: number;
  status: ShipmentStatus;
  created_at: Date;
  updated_at: Date;
  system_bp: number;
  system_fee: number;
  store_profit: number;
}

interface PaymentRow {
  id: string;
  store_id: string;
  amount: string;
  created_at: Date;
  reference: string;
}

export class ApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = "ApiError";
  }
}

const packages = [
  {
    id: "software",
    name: "ระบบอย่างเดียว",
    description: "ระบบหน้าร้านและหลังบ้านสำหรับร้านที่พร้อมเปิดเอง",
    fee: 0,
  },
  {
    id: "franchise",
    name: "ชุดแฟรนไชส์",
    description: "ระบบพร้อมชุดเปิดร้านและการดูแลจากสำนักงานใหญ่",
    fee: 0,
  },
];
const transitions: Readonly<Record<ShipmentStatus, readonly ShipmentStatus[]>> = {
  received: ["handed", "cancelled"],
  handed: ["delivered", "cancelled"],
  delivered: [],
  cancelled: [],
};

const usernamePattern = /^[a-z0-9._-]{3,40}$/;
const trackingPattern = /^[A-Z0-9._/-]+$/;
const maxMoney = 100_000_000;
const encoder = new TextEncoder();
const passwordSaltPattern = /^[0-9a-f]{32}$/;
const passwordHashPattern = /^[0-9a-f]{64}$/;
const passwordFormat = "pbkdf2-sha256";
const passwordIterations = 600_000;
const mutationLock = 797816133;

export const DUMMY_PASSWORD_HASH =
  passwordFormat + ":" + "00".repeat(16) + ":" + "00".repeat(32);

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function parseHex(value: string): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(value.length / 2);
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(value.slice(index * 2, index * 2 + 2), 16);
  }
  return bytes;
}

async function derivePassword(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
): Promise<Uint8Array<ArrayBuffer>> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    { name: "PBKDF2" },
    false,
    ["deriveBits"],
  );
  return new Uint8Array(await crypto.subtle.deriveBits({
    name: "PBKDF2",
    hash: "SHA-256",
    iterations: passwordIterations,
    salt,
  }, key, 256));
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return [
    passwordFormat,
    bytesToHex(salt),
    bytesToHex(await derivePassword(password, salt)),
  ].join(":");
}

export async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const parts = encoded.split(":");
  if (
    parts.length !== 3 || parts[0] !== passwordFormat ||
    !passwordSaltPattern.test(parts[1]) || !passwordHashPattern.test(parts[2])
  ) {
    return false;
  }
  const digest = await derivePassword(password, parseHex(parts[1]));
  const expected = parseHex(parts[2]);
  let result = 0;
  for (let index = 0; index < digest.length; index += 1) {
    result |= digest[index] ^ expected[index];
  }
  return result === 0;
}

function text(body: Payload, name: string, label: string, limit = 120): string {
  const value = body[name];
  if (typeof value !== "string" || !value.trim() || value.trim().length > limit || value.includes("\0")) {
    throw new ApiError(422, `กรุณากรอก${label}ไม่เกิน ${limit} ตัวอักษร`);
  }
  return value.trim();
}

function number(body: Payload, name: string, label: string, low: number, high: number): number {
  const value = body[name];
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < low || value > high) {
    throw new ApiError(422, `กรุณากรอก${label}ให้ถูกต้อง`);
  }
  return value;
}

function rate(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 100) {
    throw new ApiError(422, "กรุณากรอกอัตราค่าคอมมิชชัน 0–100%");
  }
  const basisPoints = Math.round(value * 100);
  if (basisPoints / 100 !== value) {
    throw new ApiError(422, "อัตราค่าคอมมิชชันต้องมีทศนิยมไม่เกิน 2 ตำแหน่ง");
  }
  return basisPoints;
}

function moneyShare(amount: number, basisPoints: number): number {
  return Math.floor((amount * basisPoints + 5000) / 10000);
}

function newId(): string {
  return crypto.randomUUID().replaceAll("-", "");
}

function publicUser(user: SessionUser) {
  return { role: user.role, name: user.name, store_id: user.store_id };
}

async function ensureStore(connection: Db, id: string, active = false): Promise<StoreRow> {
  const [store] = await connection<StoreRow[]>`
    select * from express_network.stores where id = ${id}
  `;
  if (!store || (active && store.status !== "active")) {
    throw new ApiError(422, "กรุณาเลือกสาขาที่เปิดใช้งาน");
  }
  return store;
}

async function balances(connection: Db, storeId: string) {
  const [row] = await connection<{ payable: string; system_balance: string }[]>`
    select
      coalesce((select sum(referral_fee) from express_network.stores
        where referrer_id = ${storeId} and status = 'active'), 0)
      - coalesce((select sum(amount) from express_network.payouts where store_id = ${storeId}), 0) as payable,
      coalesce((select sum(system_fee) from express_network.shipments
        where store_id = ${storeId} and status <> 'cancelled'), 0)
      - coalesce((select sum(amount) from express_network.system_collections
        where store_id = ${storeId}), 0) as system_balance
  `;
  return { payable: Number(row.payable), system_balance: Number(row.system_balance) };
}

async function storeView(connection: Db, store: StoreRow) {
  return { ...store, ...await balances(connection, store.id) };
}

async function appState(connection: Db, user: SessionUser) {
  const scope = user.role === "admin" ? null : user.store_id;
  const [row] = await connection<{ state: Record<string, unknown> }[]>`
    with
    scoped_stores as (
      select s.*,
        coalesce((select sum(r.referral_fee) from express_network.stores r
          where r.referrer_id = s.id and r.status = 'active'), 0)
        - coalesce((select sum(p.amount) from express_network.payouts p where p.store_id = s.id), 0) as payable,
        coalesce((select sum(s2.system_fee) from express_network.shipments s2
          where s2.store_id = s.id and s2.status <> 'cancelled'), 0)
        - coalesce((select sum(c.amount) from express_network.system_collections c where c.store_id = s.id), 0)
          as system_balance
      from express_network.stores s where (${scope}::text is null or s.id = ${scope})
    ),
    scoped_shipments as (
      select * from express_network.shipments where (${scope}::text is null or store_id = ${scope})
    ),
    scoped_payouts as (
      select id, store_id, amount, created_at, reference from express_network.payouts
      where (${scope}::text is null or store_id = ${scope})
    ),
    scoped_collections as (
      select id, store_id, amount, created_at, reference from express_network.system_collections
      where (${scope}::text is null or store_id = ${scope})
    ),
    scoped_referrals as (
      select id, name, referrer_id, status, paid_at, referral_fee, created_at from express_network.stores
      where referrer_id is not null and (${scope}::text is null or referrer_id = ${scope})
    )
    select jsonb_build_object(
      'stores', coalesce((select jsonb_agg(to_jsonb(s) order by s.created_at desc, s.id) from scoped_stores s), '[]'::jsonb),
      'shipments', coalesce((select jsonb_agg(to_jsonb(s) order by s.created_at desc, s.id)
        from scoped_shipments s), '[]'::jsonb),
      'payouts', coalesce((select jsonb_agg(to_jsonb(p) order by p.created_at desc, p.id) from scoped_payouts p), '[]'::jsonb),
      'collections', coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at desc, c.id)
        from scoped_collections c), '[]'::jsonb),
      'referrals', coalesce((select jsonb_agg(to_jsonb(r) - 'created_at' order by r.created_at desc, r.id)
        from scoped_referrals r), '[]'::jsonb),
      'settings', (select jsonb_build_object('system_rate', system_bp / 100.0, 'referral_rate', referral_bp / 100.0)
        from express_network.settings where id = true)
    ) as state
  `;
  return { ...row.state, user: publicUser(user), packages };
}

async function addShipment(connection: Db, body: Payload, user: SessionUser) {
  const storeId = user.role === "store" ? user.store_id : text(body, "store_id", "สาขา", 50);
  if (storeId === null || (user.role === "store" && ![null, undefined, "", storeId].includes(body.store_id as string))) {
    throw new ApiError(403, "คุณไม่มีสิทธิ์เพิ่มรายการให้สาขานี้");
  }
  await ensureStore(connection, storeId, true);
  const carrier = text(body, "carrier", "ชื่อขนส่ง", 80);
  const tracking = text(body, "tracking", "เลขติดตามพัสดุ", 80).toUpperCase();
  if (!trackingPattern.test(tracking)) {
    throw new ApiError(422, "เลขติดตามพัสดุใช้ตัวอักษรภาษาอังกฤษ ตัวเลข หรืออักขระ . _ / -");
  }
  const recipient = text(body, "recipient", "ชื่อผู้รับ");
  const weight = number(body, "weight", "น้ำหนัก", 1, 100_000);
  const price = number(body, "price", "ค่าบริการ", 0, maxMoney);
  const cost = number(body, "cost", "ต้นทุน", 0, maxMoney);
  const [{ system_bp }] = await connection<{ system_bp: number }[]>`
    select system_bp from express_network.settings where id = true
  `;
  const systemFee = moneyShare(Math.max(price - cost, 0), system_bp);
  const storeProfit = price - cost - systemFee;
  const [shipment] = await connection<ShipmentRow[]>`
    insert into express_network.shipments
      (id, store_id, carrier, tracking, recipient, weight, price, cost, status, system_bp, system_fee, store_profit)
    values (${newId()}, ${storeId}, ${carrier}, ${tracking}, ${recipient}, ${weight}, ${price}, ${cost},
      'received', ${system_bp}, ${systemFee}, ${storeProfit})
    on conflict ((lower(carrier)), tracking) do nothing returning *
  `;
  if (!shipment) throw new ApiError(409, "เลขติดตามนี้มีอยู่แล้วสำหรับขนส่งที่เลือก");
  await connection`
    insert into express_network.shipment_events (shipment_id, status, username)
    values (${shipment.id}, 'received', ${user.username})
  `;
  return shipment;
}

async function updateShipment(connection: Db, id: string, body: Payload, user: SessionUser) {
  const status = body.status as ShipmentStatus;
  if (typeof status !== "string" || !Object.hasOwn(transitions, status)) {
    throw new ApiError(422, "กรุณาเลือกสถานะพัสดุ");
  }
  const [shipment] = await connection<ShipmentRow[]>`
    select * from express_network.shipments where id = ${id}
  `;
  if (!shipment || (user.role === "store" && shipment.store_id !== user.store_id)) {
    throw new ApiError(404, "ไม่พบรายการพัสดุ");
  }
  if (shipment.status === status) return shipment;
  if (!transitions[shipment.status].includes(status)) {
    throw new ApiError(409, "ไม่สามารถเปลี่ยนเป็นสถานะนี้จากสถานะปัจจุบัน");
  }
  const [updated] = await connection<ShipmentRow[]>`
    update express_network.shipments set status = ${status}, updated_at = now() where id = ${id} returning *
  `;
  await connection`
    insert into express_network.shipment_events (shipment_id, status, username)
    values (${id}, ${status}, ${user.username})
  `;
  return updated;
}

async function addStore(connection: Db, body: Payload) {
  const name = text(body, "name", "ชื่อร้าน");
  const province = text(body, "province", "จังหวัด", 80);
  const owner = text(body, "owner", "ชื่อเจ้าของร้าน");
  const username = text(body, "username", "ชื่อบัญชี", 40).toLowerCase();
  if (!usernamePattern.test(username)) {
    throw new ApiError(422, "ชื่อบัญชีใช้ตัวอักษรภาษาอังกฤษ ตัวเลข . _ - จำนวน 3–40 ตัว");
  }
  const password = body.password;
  if (typeof password !== "string" || password.length < 8 || password.length > 128) {
    throw new ApiError(422, "รหัสผ่านต้องมี 8–128 ตัวอักษร");
  }
  const packageId = body.package_id;
  if (packageId !== "software" && packageId !== "franchise") {
    throw new ApiError(422, "กรุณาเลือกแพ็กเกจ");
  }
  const fee = number(body, "fee", "ค่าแพ็กเกจ", 0, maxMoney);
  let referrerId: string | null = null;
  if (body.referrer_id !== undefined && body.referrer_id !== null && body.referrer_id !== "") {
    referrerId = text(body, "referrer_id", "สาขาผู้แนะนำ", 50);
    await ensureStore(connection, referrerId, true);
  }
  const [existing] = await connection`
    select 1 from express_network.users where username = ${username}
  `;
  if (existing) throw new ApiError(409, "ชื่อบัญชีนี้ถูกใช้งานแล้ว");
  const passwordHash = await hashPassword(password);
  const [store] = await connection<StoreRow[]>`
    insert into express_network.stores (id, name, province, owner, username, package_id, fee, referrer_id, status)
    values (${newId()}, ${name}, ${province}, ${owner}, ${username}, ${packageId}, ${fee}, ${referrerId}, 'pending')
    returning *
  `;
  await connection`
    insert into express_network.users (username, password_hash, name, role, store_id)
    values (${username}, ${passwordHash}, ${owner}, 'store', ${store.id})
  `;
  return storeView(connection, store);
}

async function activateStore(connection: Db, id: string, body: Payload) {
  if (body.status !== "active") throw new ApiError(422, "กรุณายืนยันการเปิดใช้งานร้าน");
  const store = await ensureStore(connection, id);
  if (store.status === "active") return storeView(connection, store);
  const [{ referral_bp }] = await connection<{ referral_bp: number }[]>`
    select referral_bp from express_network.settings where id = true
  `;
  const referralFee = store.referrer_id ? moneyShare(store.fee, referral_bp) : 0;
  const [updated] = await connection<StoreRow[]>`
    update express_network.stores set status = 'active', paid_at = now(), referral_bp = ${referral_bp},
      referral_fee = ${referralFee} where id = ${id} returning *
  `;
  return storeView(connection, updated);
}

async function updateSettings(connection: Db, body: Payload) {
  const system = rate(body.system_rate);
  const referral = rate(body.referral_rate);
  await connection`
    update express_network.settings set system_bp = ${system}, referral_bp = ${referral} where id = true
  `;
  return { system_rate: system / 100, referral_rate: referral / 100 };
}

function paymentView(payment: PaymentRow) {
  return { ...payment, amount: Number(payment.amount) };
}

async function addPayout(connection: Db, body: Payload, user: SessionUser) {
  const storeId = text(body, "store_id", "สาขา", 50);
  const reference = text(body, "reference", "เลขอ้างอิงการโอน", 100);
  const transferred = "amount" in body
    ? number(body, "amount", "ยอดโอน", 1, 2_147_483_647)
    : null;
  await ensureStore(connection, storeId, true);
  const [existing] = await connection<PaymentRow[]>`
    select id, store_id, amount, created_at, reference from express_network.payouts
    where lower(reference) = lower(${reference})
  `;
  if (existing) {
    if (existing.store_id === storeId && (transferred === null || Number(existing.amount) === transferred)) {
      return paymentView(existing);
    }
    throw new ApiError(409, "เลขอ้างอิงการโอนนี้ถูกใช้งานแล้ว");
  }
  const { payable } = await balances(connection, storeId);
  if (payable <= 0) throw new ApiError(409, "ร้านนี้ไม่มียอดค่าคอมมิชชันค้างจ่าย");
  const amount = transferred ?? payable;
  if (amount > payable) throw new ApiError(409, "ยอดโอนสูงกว่ายอดค้างจ่ายล่าสุด กรุณาตรวจสอบยอดและรายการจ่าย");
  const [payout] = await connection<PaymentRow[]>`
    insert into express_network.payouts (id, store_id, amount, reference, username)
    values (${newId()}, ${storeId}, ${amount}, ${reference}, ${user.username})
    returning id, store_id, amount, created_at, reference
  `;
  return paymentView(payout);
}

async function addCollection(connection: Db, body: Payload, user: SessionUser) {
  const storeId = text(body, "store_id", "สาขา", 50);
  const reference = text(body, "reference", "เลขอ้างอิงการรับเงิน", 100);
  const amount = number(body, "amount", "ยอดรับชำระ", 1, 2_147_483_647);
  await ensureStore(connection, storeId, true);
  const [existing] = await connection<PaymentRow[]>`
    select id, store_id, amount, created_at, reference from express_network.system_collections
    where lower(reference) = lower(${reference})
  `;
  if (existing) {
    if (existing.store_id === storeId && Number(existing.amount) === amount) return paymentView(existing);
    throw new ApiError(409, "เลขอ้างอิงการรับเงินนี้ถูกใช้งานแล้ว");
  }
  const { system_balance } = await balances(connection, storeId);
  if (amount > system_balance) throw new ApiError(409, "ยอดรับชำระสูงกว่ายอดส่วนแบ่งระบบค้างชำระล่าสุด");
  const [collection] = await connection<PaymentRow[]>`
    insert into express_network.system_collections (id, store_id, amount, reference, username)
    values (${newId()}, ${storeId}, ${amount}, ${reference}, ${user.username})
    returning id, store_id, amount, created_at, reference
  `;
  return paymentView(collection);
}

export async function runAuthorized(
  connection: Db,
  user: SessionUser,
  method: string,
  path: string,
  body: Payload,
): Promise<{ data: unknown; status: number }> {
  if (user.role === "store" && !user.store_id) throw new ApiError(403, "บัญชีนี้ยังไม่มีสาขา");
  if (method === "GET" && path === "/api/state") {
    return { data: await appState(connection, user), status: 200 };
  }
  if (method === "POST" || method === "PATCH" || method === "PUT") {
    // Match the SQLite transaction's ordering for rates, parcel reversals, and ledger writes.
    await connection`select pg_advisory_xact_lock(${mutationLock}::bigint)`;
  }
  if (method === "POST" && path === "/api/shipments") {
    return { data: await addShipment(connection, body, user), status: 201 };
  }
  const shipmentMatch = path.match(/^\/api\/shipments\/([a-zA-Z0-9-]+)$/);
  if (method === "PATCH" && shipmentMatch) {
    return { data: await updateShipment(connection, shipmentMatch[1], body, user), status: 200 };
  }
  if (user.role !== "admin") throw new ApiError(403, "เฉพาะสำนักงานใหญ่ที่จัดการรายการนี้ได้");
  if (method === "POST" && path === "/api/stores") {
    return { data: await addStore(connection, body), status: 201 };
  }
  const storeMatch = path.match(/^\/api\/stores\/([a-zA-Z0-9-]+)$/);
  if (method === "PATCH" && storeMatch) {
    return { data: await activateStore(connection, storeMatch[1], body), status: 200 };
  }
  if (method === "PUT" && path === "/api/settings") {
    return { data: await updateSettings(connection, body), status: 200 };
  }
  if (method === "POST" && path === "/api/payouts") {
    return { data: await addPayout(connection, body, user), status: 201 };
  }
  if (method === "POST" && path === "/api/collections") {
    return { data: await addCollection(connection, body, user), status: 201 };
  }
  throw new ApiError(404, "ไม่พบรายการหรือวิธีดำเนินการนี้");
}
