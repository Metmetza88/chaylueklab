import {
  apply,
  initial,
  envelope,
  type Store,
  type Input,
  type Command,
} from "../src/domain.ts";
export interface Statement {
  bind(...args: (string | number)[]): Statement;
  all<T>(): Promise<{ results: T[] }>;
}
export interface Database {
  prepare(query: string): Statement;
  batch(statements: Statement[]): Promise<unknown[]>;
}
type RecordPart = { part: number; revision: number; payload: string };
const operator = "owner";
function start() {
  const s = initial();
  s.plans = [];
  s.grants.push({ user: operator, branch: "*", role: "Super Admin" });
  s.branches.push({
    code: "STK-01",
    name: "J&T Home ซอยโรงพยาบาลสตึก",
    plan: "SOFTWARE",
    active: true,
    until: "9999-12-31",
    contract: "",
    equipment: "",
    setup: 0,
    products: [],
    sales: [],
    shifts: [],
    entries: [],
    tickets: [],
    flags: [],
    shares: { system: 0, referral: 0 },
  });
  return s;
}
async function read(db: Database, owner: string) {
  const { results } = await db
    .prepare(
      "SELECT part,revision,payload FROM express_snapshot WHERE owner=? ORDER BY part",
    )
    .bind(owner)
    .all<RecordPart>();
  if (!results.length) return { version: 0, state: start() };
  const version = results[0].revision;
  if (results.some((row, i) => row.part !== i || row.revision !== version))
    throw Error("Incomplete snapshot");
  return {
    version,
    state: JSON.parse(results.map((x) => x.payload).join("")) as Store,
  };
}
async function fingerprint(input: Input) {
  const raw = new TextEncoder().encode(JSON.stringify(input));
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", raw)),
    (n) => n.toString(16).padStart(2, "0"),
  ).join("");
}
// A single D1 batch changes the version, the receipt, inventory, shifts and credits.
// A unique owner/sequence pair rejects a competing write without erasing its data.
async function commit(
  db: Database,
  owner: string,
  seq: number,
  key: string,
  hash: string,
  state: Store,
) {
  const changes = [
    db
      .prepare(
        "INSERT INTO express_operations(owner,seq,operation,fingerprint) VALUES(?,?,?,?)",
      )
      .bind(owner, seq, key, hash),
    db.prepare("DELETE FROM express_snapshot WHERE owner=?").bind(owner),
  ];
  const raw = JSON.stringify(state);
  for (let offset = 0; offset < raw.length;) {
    let end = Math.min(offset + 160000, raw.length);
    if (/[\uD800-\uDBFF]/.test(raw.charAt(end - 1))) end--;
    changes.push(
      db
        .prepare(
          "INSERT INTO express_snapshot(owner,part,revision,payload) VALUES(?,?,?,?)",
        )
        .bind(owner, changes.length - 2, seq, raw.slice(offset, end)),
    );
    offset = end;
  }
  await db.batch(changes);
}
const allowed = new Set<Command["kind"]>([
  "open",
  "close",
  "sale",
  "void",
  "stock",
  "product",
  "ledger",
  "rate",
  "removeRate",
  "parcel",
  "walletMode",
  "walletRate",
  "walletTopup",
  "branch",
  "license",
]);
function json(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
function checkCommand(c: Command) {
  if (!allowed.has(c.kind)) return false;
  if (c.kind === "walletTopup" && c.initialRates !== undefined) return false;
  if (c.kind === "branch" && c.application) return false;
  if (c.kind === "license" && !c.active) return false;
  if (c.kind === "branch" || c.kind === "license")
    return (
      c.plan === "SOFTWARE" &&
      c.until === "9999-12-31" &&
      !c.setup &&
      !c.equipment &&
      !c.contract
    );
  return true;
}
export async function register(req: Request, db: Database) {
  const owner = req.headers.get("oai-authenticated-user-id")?.trim();
  if (!owner) return json({ error: "login" }, 401);
  if (req.method !== "GET" && req.method !== "POST")
    return json({ error: "method" }, 405);
  const site = req.headers.get("sec-fetch-site");
  if (
    (site && site !== "same-origin") ||
    req.headers.get("x-express") !== "counter-v1"
  )
    return json({ error: "origin" }, 403);
  try {
    if (req.method === "GET") {
      const seen = new URL(req.url).searchParams.get("after");
      if (seen !== null) {
        const row = await db
          .prepare(
            "SELECT revision FROM express_snapshot WHERE owner=? AND part=0",
          )
          .bind(owner)
          .all<{ revision: number }>();
        if (String(row.results[0]?.revision ?? 0) === seen)
          return new Response(null, {
            status: 204,
            headers: { "Cache-Control": "no-store" },
          });
      }
      return json(await read(db, owner));
    }
    if (req.headers.get("content-type")?.split(";")[0] !== "application/json")
      return json({ error: "format" }, 415);
    if (Number(req.headers.get("content-length")) > 32000)
      return json({ error: "size" }, 413);
    const text = await req.text();
    if (text.length > 32000) return json({ error: "size" }, 413);
    let raw: { version?: number };
    try {
      raw = JSON.parse(text);
    } catch {
      return json({ error: "format" }, 400);
    }
    const parsed = envelope.safeParse(raw);
    if (
      !parsed.success ||
      parsed.data.revision === undefined ||
      !Number.isSafeInteger(raw.version)
    )
      return json({ error: "invalid" }, 400);
    const data = parsed.data,
      c = data.command;
    if (!checkCommand(c)) return json({ error: "action" }, 403);
    const hash = await fingerprint(data);
    const previous = async () =>
      (
        await db
          .prepare(
            "SELECT fingerprint FROM express_operations WHERE owner=? AND operation=?",
          )
          .bind(owner, data.key)
          .all<{ fingerprint: string }>()
      ).results[0];
    const replay = async (prior: { fingerprint: string }) =>
      prior.fingerprint === hash
        ? json(await read(db, owner))
        : json({ error: "key" }, 409);
    const existing = await previous();
    if (existing) return await replay(existing);
    const { version, state } = await read(db, owner);
    if (
      raw.version !== version ||
      !state.branches.some((b) => b.code === data.branch)
    )
      return json({ error: "stale" }, 412);
    let next: Store;
    try {
      // The built-in package catalog is not offered to a shop operator.
      state.plans = [{ name: "SOFTWARE", price: 0 }];
      next = apply(state, data, operator);
      next.plans = [];
      if (c.kind === "branch")
        next.branches[next.branches.length - 1].shares = {
          system: 0,
          referral: 0,
        };
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      if (msg === "Stale branch") return json({ error: "stale" }, 412);
      const reason = msg.split(" / ")[0];
      return json(
        { error: /^[ก-๙ ]+$/.test(reason) ? reason : "invalid" },
        409,
      );
    }
    try {
      await commit(db, owner, version + 1, data.key, hash, next);
    } catch {
      const prior = await previous();
      if (prior) return await replay(prior);
      if ((await read(db, owner)).version !== version)
        return json({ error: "stale" }, 412);
      throw Error("Save failed");
    }
    return json({ version: version + 1, state: next });
  } catch {
    return json({ error: "unavailable" }, 503);
  }
}
