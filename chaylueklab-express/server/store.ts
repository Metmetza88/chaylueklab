import { createHash } from "node:crypto";
import { apply, initial, envelope, ensure, type Store } from "../src/domain.ts";
export type Query = (
  sql: string,
  args?: string[],
) => Promise<Record<string, unknown>[]>;
export async function identify(q: Query, user: string) {
  await q("set local role express_runtime");
  await q("select set_config('express.actor',$1,true)", [user]);
}
export async function throttle(q: Query, user: string) {
  await identify(q, user);
  const rows = await q(
    `insert into express.rate as r values($1,floor(extract(epoch from now())/60),1)
on conflict(actor) do update set minute=excluded.minute,hits=case when r.minute=excluded.minute then r.hits+1 else 1 end returning hits`,
    [user],
  );
  return Number(rows[0].hits) <= 90;
}
async function read(q: Query): Promise<Store> {
  const s = initial();
  const plans = (await q("select plans from express.catalog"))[0]?.plans;
  if (plans) s.plans = plans as Store["plans"];
  s.branches = (await q("select data from express.branches order by code")).map(
    (r) => r.data,
  ) as Store["branches"];
  s.grants = (await q(
    'select actor as "user",code as branch,role from express.members',
  )) as Store["grants"];
  s.orders = (
    await q("select data from express.requests order by data->>'at' desc")
  ).map((r) => r.data) as Store["orders"];
  s.audit = (await q(
    'select actor as "user",code as branch,id,at,kind from express.audit order by at desc limit 250',
  )) as Store["audit"];
  return s;
}
// Caller owns the transaction. No SQL identifiers come from the request.
export async function run(q: Query, user: string, raw?: unknown) {
  await identify(q, user);
  if (raw === undefined) return read(q);
  const input = envelope.parse(raw);
  const digest = createHash("sha256")
    .update(JSON.stringify(input))
    .digest("hex");
  await q("select pg_advisory_xact_lock(7100351)");
  const prior = await q(
    "select digest from express.audit where actor=$1 and id=$2",
    [user, input.key],
  );
  const before = await read(q);
  if (prior.length) {
    ensure(prior[0].digest === digest, "Duplicate key");
    return before;
  }
  const next = apply(before, input, user);
  const c = input.command;
  const a = next.audit[0];
  const json = JSON.stringify;
  if (c.kind === "plan")
    await q(
      "insert into express.catalog(plans) values($1::text::jsonb) on conflict(id) do update set plans=excluded.plans",
      [json(next.plans)],
    );
  else if (c.kind === "request")
    await q("insert into express.requests values($1,$2,$3::text::jsonb)", [
      input.key,
      user,
      json(next.orders[0]),
    ]);
  else if (c.kind !== "progress") {
    const b = next.branches.find((x) => x.code === a.branch);
    ensure(b);
    if (c.kind === "branch")
      await q("insert into express.branches values($1,$2::text::jsonb)", [
        b.code,
        json(b),
      ]);
    else if (c.kind !== "grant")
      ensure(
        (
          await q(
            "update express.branches set data=$2::text::jsonb where code=$1 returning code",
            [b.code, json(b)],
          )
        ).length,
      );
    if (c.kind === "packagePaid" && c.referrer) {
      const receiver = next.branches.find((x) => x.code === c.referrer);
      ensure(receiver);
      ensure(
        (
          await q(
            "update express.branches set data=$2::text::jsonb where code=$1 returning code",
            [receiver.code, json(receiver)],
          )
        ).length === 1,
      );
    }
    if (c.kind === "grant" || (c.kind === "branch" && c.application)) {
      const actor =
        c.kind === "grant"
          ? c.user
          : next.orders.find((o) => o.id === c.application)?.user;
      ensure(actor);
      const grant = next.grants.find(
        (g) => g.user === actor && g.branch === b.code,
      );
      await q("delete from express.members where actor=$1 and code=$2", [
        actor,
        b.code,
      ]);
      if (grant)
        await q("insert into express.members values($1,$2,$3)", [
          actor,
          b.code,
          grant.role,
        ]);
    }
  }
  const changed =
    c.kind === "progress" ? c.id : c.kind === "branch" ? c.application : null;
  if (changed)
    await q("update express.requests set data=$2::text::jsonb where id=$1", [
      changed,
      json(next.orders.find((o) => o.id === changed)),
    ]);
  await q("insert into express.audit values($1,$2,$3,$4,$5,$6)", [
    user,
    input.key,
    a.at,
    a.branch,
    c.kind,
    digest,
  ]);
  return read(q);
}

// Limit the browser payload to the responsibilities of each account.
// The reducer always sees the complete records inside its transaction.
export function project(s: Store, user: string) {
  if (s.grants.some((g) => g.user === user && g.role === "Super Admin"))
    return s;
  const view = structuredClone(s);
  view.grants = view.grants.filter((g) => g.user === user);
  view.branches = view.branches.filter((b) =>
    view.grants.some((g) => g.branch === b.code),
  );
  view.orders = view.orders.filter((o) => o.user === user);
  view.audit = view.audit.filter((a) =>
    view.branches.some((b) => b.code === a.branch),
  );
  for (const b of view.branches) {
    const role = s.grants.find(
      (g) => g.branch === b.code && g.user === user,
    )?.role;
    // Provider costs and the spread are private to the platform.
    if (b.wallet) {
      const canReview =
        role === "Owner" || role === "Manager" || role === "Accountant";
      b.wallet.rates = b.wallet.rates.map(({ carrier, maxGrams, sell }) => ({
        carrier,
        maxGrams,
        sell,
      }));
      b.wallet.movements = b.wallet.movements.map(
        ({ id, at, kind, delta, receipt, reference }) => ({
          id,
          at,
          kind,
          delta,
          receipt,
          ...(canReview && reference ? { reference } : {}),
        }),
      );
      if (!canReview) b.wallet.requests = [];
    }
    delete b.sandboxMarkup;
    delete b.sandboxJobs;
    delete b.sandboxAccess;
    if (role !== "Owner" && role !== "Accountant") {
      delete b.settlements;
      delete b.rewards;
      delete b.paidPackage;
    } else if (b.paidPackage) delete b.paidPackage.referrer;
    if (role !== "Owner") {
      delete b.drafts;
      b.equipment = "";
      b.contract = "";
      b.setup = 0;
    }
    if (role === "Accountant") {
      for (const { parcel: p } of b.sales)
        if (p)
          Object.assign(p, {
            sender: "—",
            senderAddress: "",
            senderPhone: "",
            receiver: "—",
            address: "",
            phone: "",
          });
    }
    if (role === "Staff" || role === "Accountant")
      view.audit = view.audit.filter((a) => a.branch !== b.code);
  }
  return view;
}
