// Integration for the PR #65 isolated PostgreSQL and PGlite tests ONLY. No new route or DB.
import { identify, type Query } from "./store.ts";
import { verified } from "./line.ts";
import {
  branch,
  hold,
  preview,
  type Binding,
  type Result,
  type Sale,
  type Scope,
  type Wire,
} from "./satuek-scan.ts";

type Tx = <T>(fn: (q: Query) => Promise<T>) => Promise<T>;
export type FixtureSession = {
  tx: Tx;
  actor: string;
  scope: Scope;
  now: number;
  readCurrentLink: (q: Query) => Promise<Binding | null>;
};

// No service role. Use a fixture-only principal with an explicit branch role.
// Reuse the POS lock and audit table. No receipt mutation, no wallet writes.
export async function previewFromExpress(
  session: FixtureSession,
  packet: Wire,
  consent: Wire,
): Promise<Result> {
  if (
    process.env.NODE_ENV !== "test" ||
    process.env.DATABASE_URL ||
    process.env.VERCEL ||
    !session.scope.enabledForFixtures
  )
    return hold();
  return session.tx(async (q) => {
    const { actor, scope, now } = session;
    await identify(q, actor);
    // A new read snapshot after waiting on the POS lock is required.
    const isolation = await q(
      "select current_setting('transaction_isolation') as level",
    );
    if (isolation[0]?.level !== "read committed") return hold();
    await q("select pg_advisory_xact_lock(7100351)");
    const rows = await q(
      `select b.data->'sales' as sales
       from express.branches b join express.members m on m.code=b.code
       where b.code=$1 and m.actor=express.uid() and m.role in ('Owner','Manager')
         and b.data->>'active'='true'
         and (b.data->>'until')::date >= (now() at time zone 'Asia/Bangkok')::date`,
      [branch],
    );
    if (rows.length !== 1 || !Array.isArray(rows[0].sales)) return hold();
    const binding = await session.readCurrentLink(q);
    return preview(
      scope,
      packet,
      consent,
      {
        now,
        binding,
        sales: rows[0].sales as Sale[],
        reserve: async (digest, id) => {
          // The partial unique index covers retries across actors and transactions.
          // An explicit conflict target fails closed without the test migration.
          const added = await q(
            `insert into express.audit(actor,id,at,code,kind,digest)
           values(express.uid(),$1::uuid,now(),$2,'satuek_scan_preview_v1',$3)
           on conflict (code,digest) where kind='satuek_scan_preview_v1'
           do nothing returning id`,
            [id, branch, digest],
          );
          return added.length === 1;
        },
      },
      verified,
    );
  });
}
